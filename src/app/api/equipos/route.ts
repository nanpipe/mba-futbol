import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { miembroActual } from '@/lib/miembro'
import { isUUID } from '@/lib/validation'
import type { JugadorEquipo } from '@/types/admin'
import { jugadoresDelPartido, persistirEquipos } from '@/lib/equipos'
import { lineasDe, ordenar } from '@/lib/formacion'
import { nombreColor } from '@/lib/planAlineacion'
import { queLlevar } from '@/lib/camiseta'
import { moduloActivoClub } from '@/lib/modulosServidor'
import { BASE_RATING } from '@/lib/puntaje'
import { logActivity } from '@/lib/activityLog'
import { getClubNombre } from '@/lib/club'

export const dynamic = 'force-dynamic'

// GET /api/equipos?partido_id=xxx — returns saved teams (any authenticated user)
export async function GET(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  const clubId = yo.club_id

  const partido_id = req.nextUrl.searchParams.get('partido_id')
  if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })

  const { data: equipos } = await admin
    .from('equipos')
    .select('id, nombre, confirmado, color, portero_fijo, formacion, alineacion')
    .eq('club_id', clubId)
    .eq('partido_id', partido_id)
    .order('nombre')

  if (!equipos || equipos.length === 0) return NextResponse.json({ ok: true, equipos: null })

  const [{ data: jugadores }, { data: invitadosEnEquipo }] = await Promise.all([
    admin
      .from('equipo_jugadores')
      .select('equipo_id, player_id, profiles(id, username, avatar_url, posicion, posiciones, habilidad, numero)')
      .in('equipo_id', equipos.map(e => e.id)),
    admin
      .from('invitados')
      .select('id, nombre, equipo_id')
      .in('equipo_id', equipos.map(e => e.id)),
  ])

  // Rating is the stateful 1–5 score on profiles.habilidad (v2).
  const byEquipo: Record<string, JugadorEquipo[]> = {}
  for (const row of (jugadores ?? [])) {
    const prof = (row as unknown as { profiles: JugadorEquipo }).profiles
    if (!byEquipo[row.equipo_id]) byEquipo[row.equipo_id] = []
    byEquipo[row.equipo_id].push(prof)
  }
  // Re-attach invitados to their team
  for (const inv of (invitadosEnEquipo ?? []) as { id: string; nombre: string; equipo_id: string }[]) {
    if (!inv.equipo_id) continue
    if (!byEquipo[inv.equipo_id]) byEquipo[inv.equipo_id] = []
    byEquipo[inv.equipo_id].push({
      id: inv.id,
      username: `${inv.nombre} *`,
      avatar_url: null,
      posicion: 'cualquiera',
      habilidad: BASE_RATING,
    })
  }

  return NextResponse.json({
    ok: true,
    // `jugadores` ya va en orden: arquero, líneas y banca.
    equipos: equipos.map(({ alineacion, ...e }) => ({
      ...e,
      jugadores: ordenar(byEquipo[e.id] ?? [], alineacion),
    })),
  })
}

// POST /api/equipos — admin actions
export async function POST(req: NextRequest) {
  const m = await miembroActual(req, { rol: 'admin' }); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  const clubId = yo.club_id

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON inválido' }, { status: 400 }) }

  const { accion, partido_id } = body
  if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })

  // ── jugadores: a quién hay que repartir ───────────────────────────────────
  if (accion === 'jugadores') {
    try {
      const jugadores = await jugadoresDelPartido(admin, partido_id as string, clubId)
      if (!jugadores) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })
      return NextResponse.json({ ok: true, jugadores })
    } catch (e) {
      console.error('[equipos] jugadores:', e)
      return NextResponse.json({ error: 'No se pudo cargar la lista. Intenta de nuevo.' }, { status: 500 })
    }
  }

  // ── guardar: save (or overwrite) teams in DB ──────────────────────────────
  if (accion === 'guardar') {
    const lista = body.equipos
    const valida = (e: unknown): e is { jugadores: { id: string }[]; formacion?: string | null; portero_fijo?: boolean } => {
      const x = e as { jugadores?: unknown; formacion?: unknown } | null
      return Array.isArray(x?.jugadores) && x.jugadores.every(p => isUUID((p as { id?: unknown } | null)?.id))
        && (x.formacion == null || (typeof x.formacion === 'string' && !!lineasDe(x.formacion)))
    }
    if (!Array.isArray(lista) || !lista.every(valida)) return NextResponse.json({ error: 'Los equipos o la formación no son válidos' }, { status: 400 })

    const saved = await persistirEquipos(admin, partido_id as string, clubId,
      lista.map(e => ({ jugadores: e.jugadores, formacion: e.formacion, portero_fijo: e.portero_fijo === true })))
    if (!saved.ok) return NextResponse.json({ error: saved.error ?? 'Error guardando equipos' }, { status: saved.status ?? 500 })

    await logActivity({
      club_id: clubId, user_id: yo.id,
      username: yo.username,
      accion: 'guardar_equipos',
      detalles: { partido_id, totales: saved.totales },
    })
    return NextResponse.json({ ok: true, mensaje: 'Equipos guardados.' })
  }

  // ── confirmar: lock teams + send push ─────────────────────────────────────
  if (accion === 'confirmar') {
    const { data: equipos } = await admin
      .from('equipos')
      .select('id, nombre, color')
      .eq('club_id', clubId)
      .eq('partido_id', partido_id as string)

    const { data: pTipoConf } = await admin.from('partidos').select('colores, camiseta_propia').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle()
    if (!pTipoConf) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })
    const minEquipos = (pTipoConf as { colores: string[] }).colores.length

    if (!equipos || equipos.length < minEquipos) {
      return NextResponse.json({ error: `Primero guarda los equipos (se necesitan ${minEquipos}).` }, { status: 400 })
    }

    // Mark confirmed
    await admin.from('equipos').update({ confirmado: true }).eq('partido_id', partido_id as string).eq('club_id', clubId)
    await admin.from('partidos').update({ equipos_confirmados: true }).eq('id', partido_id as string).eq('club_id', clubId)

    // Get player lists for notifications (include email for fallback)
    const { data: jAll } = await admin
      .from('equipo_jugadores')
      .select('equipo_id, player_id, profiles(username, email)')
      .in('equipo_id', equipos.map(e => e.id))

    type JugadorRow = { equipo_id: string; player_id: string; profiles: { username: string; email: string } }

    const nombresPorEquipo: Record<string, string[]> = {}
    for (const row of (jAll ?? []) as unknown as JugadorRow[]) {
      const eq = equipos.find(e => e.id === row.equipo_id)
      const username = row.profiles?.username ?? ''
      if (eq) {
        if (!nombresPorEquipo[eq.nombre]) nombresPorEquipo[eq.nombre] = []
        nombresPorEquipo[eq.nombre].push(username)
      }
    }

    const colorDe = (equipoId?: string) => nombreColor(equipos.find(e => e.id === equipoId)?.color ?? null)
    const playerIds = (jAll ?? []).map((r: unknown) => (r as JugadorRow).player_id)

    // Push notifications
    const { data: subs } = await admin
      .from('push_subscriptions')
      .select('endpoint, p256dh, auth, club_id, player_id')
      .in('player_id', playerIds)

    const { sendPush, isDeadPushError } = await import('@/lib/push')
    const subsPlayerIds = new Set((subs ?? []).map((s: { player_id: string }) => s.player_id))

    const { canalesClub } = await import('@/lib/notifications')
    const canales = await canalesClub(admin, clubId, 'equipos')
    const conCamiseta = !!(pTipoConf as { camiseta_propia?: boolean }).camiseta_propia || await moduloActivoClub(admin, clubId, 'usar_uniforme')
    for (const sub of canales.push ? subs ?? [] : []) {
      const equipo = (jAll as unknown as JugadorRow[])?.find(j => j.player_id === sub.player_id)
      const colorEq = colorDe(equipo?.equipo_id)
      const color = equipos.find(e => e.id === equipo?.equipo_id)?.color
      try {
        await sendPush(sub, {
          title: `⚽ Equipo ${colorEq} confirmado`,
          body: `${conCamiseta && color ? queLlevar(color) : `Juegas con el equipo ${colorEq}.`} Revisa la alineación en la app.`,
          url: '/',
        })
      } catch (err) {
        if (isDeadPushError(err)) await admin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        else console.error('[equipos] sendPush failed:', err)
      }
    }

    // Email fallback — players without push subscription
    const { sendEquipoConfirmado } = await import('@/lib/email')
    const { slugDeClub } = await import('@/lib/push')
    const clubSlug = await slugDeClub(clubId)
    const sinPush = !canales.email ? [] : (jAll as unknown as JugadorRow[])?.filter(j => !subsPlayerIds.has(j.player_id)) ?? []
    for (const jugador of sinPush) {
      const email = jugador.profiles?.email
      const username = jugador.profiles?.username ?? '?'
      const nombreEq = equipos.find(e => e.id === jugador.equipo_id)?.nombre ?? '?'
      const colorEq = colorDe(jugador.equipo_id)
      const compañeros = (nombresPorEquipo[nombreEq] ?? []).filter(n => n !== username)
      if (email) {
        await sendEquipoConfirmado({ email, username, colorEq, compañeros, clubNombre: getClubNombre(req), clubSlug }).catch(() => {})
      }
    }

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'confirmar_equipos', detalles: { partido_id } })
    return NextResponse.json({ ok: true, mensaje: 'Equipos confirmados y jugadores notificados.' })
  }

  // ── resetear: delete teams for a match ────────────────────────────────────
  if (accion === 'resetear') {
    // FK on delete set null clears invitados.equipo_id automatically
    const { error } = await admin.from('equipos').delete().eq('partido_id', partido_id as string).eq('club_id', clubId)
    if (error) return NextResponse.json({ error: 'No se pudieron eliminar los equipos. Intenta de nuevo.' }, { status: 500 })
    await admin.from('partidos').update({ equipos_confirmados: false }).eq('id', partido_id as string).eq('club_id', clubId)
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'resetear_equipos', detalles: { partido_id } })
    return NextResponse.json({ ok: true, mensaje: 'Equipos eliminados.' })
  }

  return NextResponse.json({ error: 'Acción no reconocida' }, { status: 400 })
}
