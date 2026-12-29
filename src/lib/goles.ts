import type { createAdminClient } from '@/lib/supabase/admin'
import { isUUID } from '@/lib/validation'
import { ASISTIDOR, DEFAULT_BADGES, esPorGoles, type Badge } from '@/lib/categorias'
import { moduloActivoClub } from '@/lib/modulosServidor'

type Admin = ReturnType<typeof createAdminClient>

export interface GolesDe { player_id: string; goles: number; asistencias: number }

/** Valida lo que anotó el admin. `null` si algo no cuadra. */
export function leerGoles(lista: unknown): GolesDe[] | null {
  if (!Array.isArray(lista) || lista.length > 60) return null
  const out: GolesDe[] = []
  const valido = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 99
  for (const g of lista as Partial<GolesDe>[]) {
    const asistencias = g?.asistencias ?? 0
    if (!isUUID(g?.player_id) || !valido(g.goles) || !valido(asistencias)) return null
    if (out.some(o => o.player_id === g.player_id)) return null
    out.push({ player_id: g.player_id, goles: g.goles, asistencias })
  }
  return out.filter(g => g.goles + g.asistencias > 0)
}

/** Por qué esa lista no va con el partido, o null si va. */
export async function golesNoCuadran(
  admin: Admin, clubId: string, partidoId: string, goles: GolesDe[], golesA: number, golesB: number
): Promise<string | null> {
  const { data, error } = await admin.from('inscripciones').select('player_id')
    .eq('club_id', clubId).eq('partido_id', partidoId).eq('estado', 'confirmado')
  if (error) throw new Error(error.message)
  const jugaron = new Set(((data ?? []) as { player_id: string }[]).map(i => i.player_id))
  if (goles.some(g => !jugaron.has(g.player_id))) return 'Ese jugador no estuvo en el partido.'
  const total = golesA + golesB
  if (goles.reduce((s, g) => s + g.goles, 0) > total) return `El marcador solo tiene ${total} goles.`
  if (goles.reduce((s, g) => s + g.asistencias, 0) > total) return `No puede haber más asistencias que goles (${total}).`
  return null
}

/** Reemplaza lo anotado en el partido y lo marca como listo. Lanza si falla. */
export async function guardarGoles(admin: Admin, clubId: string, partidoId: string, goles: GolesDe[]) {
  // Primero se escribe y después se borra lo que sobra: si algo falla, no se pierde lo anotado.
  if (goles.length) {
    const { error } = await admin.from('goles')
      .upsert(goles.map(g => ({ ...g, partido_id: partidoId, club_id: clubId })), { onConflict: 'partido_id,player_id' })
    if (error) throw new Error(error.message)
  }
  let sobran = admin.from('goles').delete().eq('club_id', clubId).eq('partido_id', partidoId)
  if (goles.length) sobran = sobran.not('player_id', 'in', `(${goles.map(g => g.player_id).join(',')})`)
  const { error } = await sobran
  if (error) throw new Error(error.message)
  const { error: errListo } = await admin.from('partidos').update({ goles_listos: true }).eq('id', partidoId).eq('club_id', clubId)
  if (errListo) throw new Error(errListo.message)
}

/** Los dos reconocimientos que salen de la cuenta de goles y no del voto. */
const POR_GOLES: { campo: 'goles' | 'asistencias'; badge: Badge }[] = [
  { campo: 'goles', badge: DEFAULT_BADGES.find(b => b.id === 'goleador')! },
  { campo: 'asistencias', badge: ASISTIDOR },
]

/** Los del club más el de asistencias, que nadie configura. Para saber cuáles suman. */
export const conAutomaticos = (badges: Badge[]): Badge[] =>
  [...badges, ...POR_GOLES.map(x => x.badge).filter(b => !badges.some(o => o.id === b.id))]

/** Con goles anotados, Goleador no se vota: lo dice el marcador. */
export const sinAutomaticos = (badges: Badge[]): Badge[] =>
  badges.filter(b => !esPorGoles(b.id))

/** ¿Este partido reparte Goleador y Asistidor por la cuenta? */
export async function cuentaGoles(admin: Admin, clubId: string, tipo: string | null | undefined): Promise<boolean> {
  return tipo !== 'minitorneo' && await moduloActivoClub(admin, clubId, 'usar_goles')
}

export interface PremioPorGoles { badge: Badge; ids: string[]; cuantos: number }

/** Quién se lleva cada uno. Un empate lo comparten todos los del tope. */
export async function premiosPorGoles(admin: Admin, clubId: string, partidoId: string, badges: Badge[]): Promise<PremioPorGoles[]> {
  const { data, error } = await admin.from('goles').select('player_id, goles, asistencias').eq('club_id', clubId).eq('partido_id', partidoId)
  if (error) throw new Error(error.message)
  const filas = (data ?? []) as GolesDe[]
  return POR_GOLES.flatMap(({ campo, badge }) => {
    const cuantos = Math.max(0, ...filas.map(f => f[campo]))
    if (cuantos === 0) return []
    // Si el club le cambió el nombre o el emoji, se respeta.
    return [{ badge: badges.find(b => b.id === badge.id) ?? badge, ids: filas.filter(f => f[campo] === cuantos).map(f => f.player_id), cuantos }]
  })
}
