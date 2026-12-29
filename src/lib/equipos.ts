import type { createAdminClient } from '@/lib/supabase/admin'
import type { JugadorEquipo } from '@/types/admin'
import { NOMBRES_EQUIPO } from '@/lib/camiseta'
import { BASE_RATING } from '@/lib/puntaje'

type Admin = ReturnType<typeof createAdminClient>

/** Confirmados de un partido, con los invitados como jugadores de puntaje neutro. */
export async function jugadoresDelPartido(admin: Admin, partido_id: string, clubId: string): Promise<JugadorEquipo[] | null> {
  const { data: partido } = await admin.from('partidos').select('id').eq('id', partido_id).eq('club_id', clubId).maybeSingle()
  if (!partido) return null
  const [ins, invs] = await Promise.all([
    admin.from('inscripciones')
      .select('player_id, profiles!player_id(id, username, avatar_url, posicion, posiciones, habilidad, numero)')
      .eq('partido_id', partido_id).eq('estado', 'confirmado').order('created_at', { ascending: true }),
    admin.from('invitados').select('id, nombre').eq('partido_id', partido_id).eq('estado', 'confirmado'),
  ])
  // Una lista a medias se vería como "ya están todos repartidos".
  if (ins.error || invs.error) throw new Error((ins.error ?? invs.error)!.message)
  return [
    ...(ins.data ?? []).map(i => (i as unknown as { profiles: JugadorEquipo }).profiles).filter(Boolean),
    ...((invs.data ?? []) as { id: string; nombre: string }[]).map(i => ({
      id: i.id, username: `${i.nombre} *`, avatar_url: null, posicion: 'cualquiera', habilidad: BASE_RATING,
    })),
  ]
}

/**
 * Replace this match's teams with the given split. Guests live in `invitados`
 * rather than `equipo_jugadores`, so they're attached by equipo_id instead.
 */
export async function persistirEquipos(
  admin: Admin,
  partido_id: string,
  clubId: string,
  // Uno por color del partido y en ese orden. Cada lista: arquero, líneas y banca.
  equipos: { jugadores: { id: string }[]; formacion?: string | null; portero_fijo?: boolean }[]
): Promise<{ ok: boolean; error?: string; status?: number; totales: number[] }> {
  // El partido y los jugadores llegan del navegador: sin esto se podrían colgar
  // equipos de un partido de otro club, o meter en ellos a gente de otro.
  const pedidos = equipos.flatMap(e => e.jugadores.map(p => p.id))
  const [{ data: propio }, { data: delClub }] = await Promise.all([
    admin.from('partidos').select('id, equipos_confirmados, colores').eq('id', partido_id).eq('club_id', clubId).maybeSingle(),
    admin.from('profiles').select('id').eq('club_id', clubId),
  ])
  if (!propio) return { ok: false, error: 'Partido no encontrado', status: 404, totales: [] }
  const { colores, equipos_confirmados } = propio as { colores: string[]; equipos_confirmados: boolean | null }
  if (equipos.length !== colores.length) {
    return { ok: false, error: `Este partido es de ${colores.length} equipos. Recarga la página.`, status: 400, totales: [] }
  }
  const miembros = new Set((delClub ?? []).map((p: { id: string }) => p.id))

  const { data: invitadosIds } = await admin
    .from('invitados').select('id').eq('partido_id', partido_id)
  const invSet = new Set((invitadosIds ?? []).map((i: { id: string }) => i.id))
  if (!pedidos.every(id => miembros.has(id) || invSet.has(id))) {
    return { ok: false, error: 'Hay jugadores que no son de este partido', status: 400, totales: [] }
  }
  if (new Set(pedidos).size !== pedidos.length) {
    return { ok: false, error: 'Hay un jugador repetido', status: 400, totales: [] }
  }

  // FK on delete set null clears invitados.equipo_id automatically.
  await admin.from('equipos').delete().eq('partido_id', partido_id).eq('club_id', clubId)

  // En una sola escritura: o quedan todos los equipos o ninguno.
  const { data: creados, error: errEquipos } = await admin.from('equipos').insert(equipos.map((e, i) => ({
    club_id: clubId, partido_id, nombre: NOMBRES_EQUIPO[i], color: colores[i],
    // Retocar equipos ya confirmados no los devuelve a borrador.
    confirmado: !!equipos_confirmados,
    alineacion: e.jugadores.map(p => p.id), formacion: e.formacion ?? null, portero_fijo: e.portero_fijo ?? false,
  }))).select('id, nombre')
  if (errEquipos || !creados) return { ok: false, error: 'Error creando equipos', totales: [] }
  const idDe = (i: number) => (creados as { id: string; nombre: string }[]).find(c => c.nombre === NOMBRES_EQUIPO[i])!.id

  const filas = equipos.flatMap((e, i) => e.jugadores.filter(p => !invSet.has(p.id))
    .map(p => ({ club_id: clubId, equipo_id: idDe(i), player_id: p.id })))
  if (filas.length) {
    const { error } = await admin.from('equipo_jugadores').insert(filas)
    if (error) return { ok: false, error: 'Los equipos quedaron vacíos. Vuelve a guardarlos.', totales: [] }
  }
  await Promise.all(equipos.flatMap((e, i) => e.jugadores.filter(p => invSet.has(p.id))
    .map(p => admin.from('invitados').update({ equipo_id: idDe(i) }).eq('id', p.id))))

  return { ok: true, totales: equipos.map(e => e.jugadores.length) }
}
