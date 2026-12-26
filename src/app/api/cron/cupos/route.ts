import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendPush, isDeadPushError } from '@/lib/push'
import { leerTodo } from '@/lib/paginar'
import { calcularVentanaPartido } from '@/lib/partidos'
import { sendCuposEmail } from '@/lib/email'
import { channelsFor } from '@/lib/notifications'
import { fechaColombia } from '@/lib/promoHora'

function verifyCron(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('Authorization') !== `Bearer ${secret}`) return false
  return true
}

// GET /api/cron/cupos — runs daily at noon Colombia time (17:00 UTC)
// If a match has an open inscription window with available spots,
// notify all users who are NOT yet on the list.
export async function GET(req: NextRequest) {
  if (!verifyCron(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()
  const now = new Date()
  // Colombia date — the UTC one rolls over at 7 PM Colombia.
  const hoy = fechaColombia(now)
  let totalEnviados = 0

  // Sin tope: era global y un club con muchos partidos dejaba a otro sin aviso.
  // Los que aún no abren se descartan abajo sin más consultas.
  const partidos = await leerTodo<{ id: string; fecha: string; dia_semana: string; hora: string | null; hora_apertura: string | null; dias_antes_apertura: number | null; club_id: string; cupos_total: number }>(
    (desde, hasta) => admin
      .from('partidos')
      .select('id, fecha, dia_semana, hora, hora_apertura, dias_antes_apertura, club_id, cupos_total')
      .gte('fecha', hoy)
      .order('fecha', { ascending: true })
      .order('id')
      .range(desde, hasta))

  for (const partido of partidos) {
    const { abierta } = calcularVentanaPartido(partido)
    if (!abierta) continue

    // Count confirmed spots taken
    const { count: confirmados } = await admin
      .from('inscripciones')
      .select('id', { count: 'exact', head: true })
      .eq('partido_id', partido.id)
      .eq('estado', 'confirmado')

    const cuposLibres = ((partido as { cupos_total?: number }).cupos_total ?? 14) - (confirmados ?? 0)
    if (cuposLibres <= 0) continue

    // Get IDs of players already on the list (confirmed + waitlist)
    const { data: inscritos } = await admin
      .from('inscripciones')
      .select('player_id')
      .eq('partido_id', partido.id)

    // Channel settings for this club's 'cupos' event
    const clubId = (partido as { club_id?: string }).club_id

    // Nobody on the list gets nudged — and neither does anyone marked absent that day.
    const { data: ausentes } = clubId
      ? await admin.from('profiles').select('id')
          .eq('club_id', clubId)
          .lte('ausente_desde', partido.fecha)
          .gte('ausente_hasta', partido.fecha)
      : { data: [] }
    const inscritosIds = [
      ...(inscritos ?? []).map((i: { player_id: string }) => i.player_id),
      ...(ausentes ?? []).map((a: { id: string }) => a.id),
    ]
    const settings: Record<string, unknown> = {}
    if (clubId) {
      const { data: sRows } = await admin.from('app_settings').select('key, value').eq('club_id', clubId)
      for (const r of (sRows ?? []) as { key: string; value: unknown }[]) settings[r.key] = r.value
    }
    const ch = channelsFor(settings, 'cupos')

    // Get push subscriptions for players NOT on the list
    // Use parameterized .not().in() to avoid string concatenation
    const subsQuery = admin
      .from('push_subscriptions')
      .select('endpoint, p256dh, auth, club_id, player_id')
      .eq('club_id', clubId)

    const { data: subs } = ch.push
      ? (inscritosIds.length > 0
        ? await subsQuery.not('player_id', 'in', `(${inscritosIds.join(',')})`)
        : await subsQuery)
      : { data: [] }

    for (const sub of subs ?? []) {
      try {
        await sendPush(sub, {
          title: '⚽ Cupos disponibles',
          body: `Quedan ${cuposLibres} cupo${cuposLibres !== 1 ? 's' : ''} para el partido del ${partido.dia_semana}. ¡Anótate antes de que se llene!`,
          url: '/',
        })
        totalEnviados++
      } catch (err: unknown) {
        if (isDeadPushError(err)) {
          await admin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        } else {
          console.error('[cron/cupos] sendPush failed:', err)
        }
      }
    }

    // Send emails to approved, non-banned club players not on the list
    if (clubId && ch.email) {
      const { data: club } = await admin.from('clubs').select('nombre').eq('id', clubId).single()
      const clubNombre = (club as { nombre?: string } | null)?.nombre ?? 'el club'
      const emailProfilesQuery = admin
        .from('profiles')
        .select('id, email, username')
        .eq('club_id', clubId)
        .eq('aprobado', true)
        .eq('baneado', false)
        .neq('role', 'admin')

      const { data: eligibleProfiles } = inscritosIds.length > 0
        ? await emailProfilesQuery.not('id', 'in', `(${inscritosIds.join(',')})`)
        : await emailProfilesQuery

      for (const profile of eligibleProfiles ?? []) {
        try {
          await sendCuposEmail({
            email: (profile as { email: string }).email,
            username: (profile as { username: string }).username,
            diaSemana: partido.dia_semana,
            cuposLibres,
            clubNombre,
          })
        } catch (err) {
          console.error('[cron/cupos] sendCuposEmail failed:', err)
        }
      }
    }
  }

  console.log('[cron/cupos]', new Date().toISOString(), { enviados: totalEnviados })
  return NextResponse.json({ ok: true, enviados: totalEnviados })
}
