// Closing out a match: "was it played?", the score, and opening evaluaciones.
// Shared by the admin panel (explicit answer) and the cron (auto-mark when the
// match was clearly full), so both paths open votes and notify the same way.

import type { createAdminClient } from '@/lib/supabase/admin'
import { channelsFor } from '@/lib/notifications'
import { sendPush, isDeadPushError, slugDeClub } from '@/lib/push'
import { sendEvaluacionesEmail } from '@/lib/email'
import { applyMatchRatings, revertMatchRatings } from '@/lib/rating'
import { moduloActivoClub } from '@/lib/modulosServidor'
import { cuentaGoles } from '@/lib/goles'
import { fechaColombia } from '@/lib/promoHora'

type AdminClient = ReturnType<typeof createAdminClient>

/** Confirmed players plus confirmed guests — everyone who was down to play. */
export async function contarConfirmados(admin: AdminClient, partidoId: string): Promise<number> {
  const [ins, inv] = await Promise.all([
    admin.from('inscripciones').select('id', { count: 'exact', head: true })
      .eq('partido_id', partidoId).eq('estado', 'confirmado'),
    admin.from('invitados').select('id', { count: 'exact', head: true })
      .eq('partido_id', partidoId).eq('estado', 'confirmado'),
  ])
  // Sin el dato, un cero dejaría entrar a cualquiera.
  if (ins.error || inv.error) throw new Error(`No se pudieron contar los cupos: ${(ins.error ?? inv.error)!.message}`)
  return (ins.count ?? 0) + (inv.count ?? 0)
}

/**
 * Open evaluaciones and notify the confirmed players.
 *
 * `soloPrimeraVez` makes it a claim: it only opens (and only notifies) if they
 * were never opened before. That keeps the cron and an admin tapping "Sí, se
 * jugó" at the same moment from pushing everyone twice, and never reopens a
 * vote an admin already closed. Without it this is the manual "reopen" button.
 */
export async function abrirEvaluaciones(
  admin: AdminClient,
  partidoId: string,
  clubId: string,
  opts: { soloPrimeraVez?: boolean } = {}
): Promise<{ abiertas: boolean; push_enviados: number; jugadores: number }> {
  // Votación apagada: el partido se cierra normal, sin abrir ni avisar. El
  // puntaje se aplica al guardar el resultado porque nada queda abierto.
  if (!(await moduloActivoClub(admin, clubId, 'usar_votacion'))) return { abiertas: false, push_enviados: 0, jugadores: 0 }

  let q = admin.from('partidos')
    .update({ evaluaciones_abiertas: true, evaluaciones_ya_abiertas: true, votacion_desde: new Date().toISOString() })
    .eq('id', partidoId).eq('club_id', clubId)
  if (opts.soloPrimeraVez) q = q.eq('evaluaciones_ya_abiertas', false)
  const { data: abiertos, error } = await q.select('id, dia_semana')
  if (error) throw new Error(error.message)
  if (!abiertos || abiertos.length === 0) return { abiertas: false, push_enviados: 0, jugadores: 0 }

  const diaSemana = (abiertos[0] as { dia_semana?: string }).dia_semana ?? ''

  const { data: ins } = await admin
    .from('inscripciones').select('player_id')
    .eq('partido_id', partidoId).eq('estado', 'confirmado')
  const playerIds = (ins ?? []).map((i: { player_id: string }) => i.player_id)
  if (playerIds.length === 0) return { abiertas: true, push_enviados: 0, jugadores: 0 }

  const { data: sRows } = await admin.from('app_settings').select('key, value').eq('club_id', clubId)
  const settings: Record<string, unknown> = {}
  for (const r of (sRows ?? []) as { key: string; value: unknown }[]) settings[r.key] = r.value
  const ch = channelsFor(settings, 'evaluaciones')

  let pushEnviados = 0
  if (ch.push) {
    const { data: subs } = await admin
      .from('push_subscriptions').select('endpoint, p256dh, auth, club_id').in('player_id', playerIds)
    for (const sub of subs ?? []) {
      try {
        await sendPush(sub, {
          title: '📊 ¿Cómo jugaron?',
          body: 'Las evaluaciones del partido están abiertas. Evalúa a tus compañeros.',
          url: `/evaluar/${partidoId}`,
        })
        pushEnviados++
      } catch (err) {
        if (isDeadPushError(err)) await admin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        else console.error('[partidoCierre] sendPush failed:', err)
      }
    }
  }

  if (ch.email) {
    const { data: club } = await admin.from('clubs').select('nombre').eq('id', clubId).single()
    const clubNombre = (club as { nombre?: string } | null)?.nombre ?? 'el club'
    const clubSlug = await slugDeClub(clubId)
    const { data: perfiles } = await admin.from('profiles').select('email, username').in('id', playerIds)
    for (const p of (perfiles ?? []) as { email?: string; username?: string }[]) {
      if (!p.email) continue
      try {
        await sendEvaluacionesEmail({ email: p.email, username: p.username ?? '', diaSemana, partidoId, clubNombre, clubSlug })
      } catch (err) {
        console.error('[partidoCierre] sendEvaluacionesEmail failed:', err)
      }
    }
  }

  return { abiertas: true, push_enviados: pushEnviados, jugadores: playerIds.length }
}

/** Días en que un partido viejo todavía puede abrir su votación solo. */
export const DIAS_CIERRE = 3

/** Qué le falta a un partido jugado para que la votación abra sola. */
export function faltaParaVotar(
  p: { resultado: string | null; foto_url: string | null; goles_listos: boolean }, conGoles: boolean
): string[] {
  return [
    ...(p.resultado ? [] : ['el marcador']),
    ...(conGoles && !p.goles_listos ? ['los goles'] : []),
    ...(p.foto_url ? [] : ['la foto']),
  ]
}

/**
 * Abre la votación cuando ya está todo: marcador, goles y foto. Se llama después
 * de guardar cualquiera de los tres y solo abre una vez por partido.
 */
export async function abrirSiListo(admin: AdminClient, partidoId: string, clubId: string): Promise<{ abiertas: boolean; push_enviados: number; jugadores: number }> {
  const nada = { abiertas: false, push_enviados: 0, jugadores: 0 }
  const { data, error } = await admin.from('partidos')
    .select('fecha, tipo, jugado, resultado, foto_url, goles_listos, evaluaciones_ya_abiertas')
    .eq('id', partidoId).eq('club_id', clubId).maybeSingle()
  if (error) throw new Error(error.message)
  const p = data as { fecha: string; tipo: string; jugado: boolean | null; resultado: string | null; foto_url: string | null; goles_listos: boolean; evaluaciones_ya_abiertas: boolean } | null
  if (!p || p.jugado === false || p.evaluaciones_ya_abiertas) return nada
  // Ponerle la foto a un partido de hace un mes no le avisa a nadie.
  if (p.fecha < fechaColombia(new Date(Date.now() - DIAS_CIERRE * 86400000))) return nada
  if (faltaParaVotar(p, await cuentaGoles(admin, clubId, p.tipo)).length) return nada
  const r = await abrirEvaluaciones(admin, partidoId, clubId, { soloPrimeraVez: true })
  // El puntaje se vuelve a calcular al cerrar, con los reconocimientos.
  if (r.abiertas) await revertMatchRatings(admin, partidoId)
  return r
}

export interface ResultadoInput {
  goles_a?: unknown
  goles_b?: unknown
  /** Minitorneo: uno por equipo, en el orden de `partidos.colores`. */
  puntos?: unknown
}

const toInt = (v: unknown) => (typeof v === 'number' ? v : parseInt(String(v), 10))

/** True when the body carries a score at all (the card lets admins skip it). */
export function traeResultado(b: ResultadoInput): boolean {
  return [b.goles_a, b.goles_b, b.puntos].some(v => v !== undefined && v !== null && v !== '')
}

type Leido = { error: string } | { resultado: string; mensaje: string; update: Record<string, unknown>; detalles: Record<string, unknown> }

/** Valida el marcador sin guardar nada. */
export function leerResultado(p: { tipo: string; colores: string[] }, input: ResultadoInput): Leido {
  const valido = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 999
  if (p.tipo === 'minitorneo') {
    const puntos = input.puntos
    if (!Array.isArray(puntos) || puntos.length !== p.colores.length || !puntos.every(valido)) return { error: 'Faltan los puntos de algún equipo.' }
    const max = Math.max(...puntos)
    const ganan = p.colores.filter((_, i) => puntos[i] === max)
    const resultado = puntos.join('-')
    const ganador = ganan.length === 1 ? ganan[0] : 'empate'
    return {
      resultado, update: { resultado, puntos },
      mensaje: ganan.length === 1 ? `Guardado. Ganó ${ganador}` : `Guardado. Empate entre ${ganan.join(' y ')}`,
      detalles: { resultado, ganador, tipo: 'minitorneo' },
    }
  }
  const gA = toInt(input.goles_a), gB = toInt(input.goles_b)
  if (![gA, gB].every(valido)) return { error: 'Goles inválidos' }
  const resultado = `${gA}-${gB}`
  return {
    resultado, update: { resultado, goles_a: gA, goles_b: gB },
    mensaje: `Resultado registrado: ${resultado}`, detalles: { resultado, goles_a: gA, goles_b: gB },
  }
}

/**
 * Validate and store the score (goals, or points for a minitorneo), then
 * recompute this match's rating deltas. Rating is secondary — never fails the save.
 */
export async function guardarResultado(
  admin: AdminClient,
  partidoId: string,
  clubId: string,
  input: ResultadoInput
): Promise<{ ok: true; resultado: string; mensaje: string; detalles: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  const { data: pInfo } = await admin.from('partidos').select('tipo, colores').eq('id', partidoId).eq('club_id', clubId).maybeSingle()
  if (!pInfo) return { ok: false, status: 404, error: 'Partido no encontrado' }
  const leido = leerResultado(pInfo as { tipo: string; colores: string[] }, input)
  if ('error' in leido) return { ok: false, status: 400, error: leido.error }
  const { resultado, mensaje, update, detalles } = leido

  const { error } = await admin.from('partidos').update(update).eq('id', partidoId).eq('club_id', clubId)
  if (error) return { ok: false, status: 500, error: 'Error guardando el resultado' }

  // No-op while evaluaciones are open; they apply when the vote closes.
  try { await revertMatchRatings(admin, partidoId); await applyMatchRatings(admin, partidoId) }
  catch (e) { console.error('[rating] guardarResultado:', e) }

  return { ok: true, resultado, mensaje, detalles }
}
