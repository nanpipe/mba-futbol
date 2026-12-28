import type { createAdminClient } from '@/lib/supabase/admin'
import type { JugadorEquipo } from '@/types/admin'

type Admin = ReturnType<typeof createAdminClient>

/** Confirmados de un partido, con los invitados como jugadores de puntaje neutro. */
export async function jugadoresDelPartido(admin: Admin, partido_id: string, clubId: string): Promise<JugadorEquipo[] | null> {
  const { data: partido } = await admin.from('partidos').select('id').eq('id', partido_id).eq('club_id', clubId).maybeSingle()
  if (!partido) return null
  const [ins, invs] = await Promise.all([
    admin.from('inscripciones')
      .select('player_id, profiles!player_id(id, username, avatar_url, posicion, posiciones, habilidad)')
      .eq('partido_id', partido_id).eq('estado', 'confirmado').order('created_at', { ascending: true }),
    admin.from('invitados').select('id, nombre').eq('partido_id', partido_id).eq('estado', 'confirmado'),
  ])
  // Una lista a medias se vería como "ya están todos repartidos".
  if (ins.error || invs.error) throw new Error((ins.error ?? invs.error)!.message)
  return [
    ...(ins.data ?? []).map(i => (i as unknown as { profiles: JugadorEquipo }).profiles).filter(Boolean),
    ...((invs.data ?? []) as { id: string; nombre: string }[]).map(i => ({
      id: i.id, username: `${i.nombre} *`, avatar_url: null, posicion: 'cualquiera', habilidad: 3.0,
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
  // Cada lista va en orden: arquero, líneas y banca.
  teams: {
    equipoA: { id: string }[]; equipoB: { id: string }[]; equipoC?: { id: string }[]
    formaciones?: { A?: string; B?: string }
    porteroFijo?: { A?: boolean; B?: boolean }
  }
): Promise<{ ok: boolean; error?: string; status?: number; totales: number[] }> {
  const esMinitorneo = !!teams.equipoC

  // El partido y los jugadores llegan del navegador: sin esto se podrían colgar
  // equipos de un partido de otro club, o meter en ellos a gente de otro.
  const pedidos = [teams.equipoA, teams.equipoB, teams.equipoC].flatMap(l => (l ?? []).map(p => p.id))
  const [{ data: propio }, { data: delClub }] = await Promise.all([
    admin.from('partidos').select('id, equipos_confirmados').eq('id', partido_id).eq('club_id', clubId).maybeSingle(),
    admin.from('profiles').select('id').eq('club_id', clubId),
  ])
  if (!propio) return { ok: false, error: 'Partido no encontrado', status: 404, totales: [] }
  const miembros = new Set((delClub ?? []).map((p: { id: string }) => p.id))

  const { data: invitadosIds } = await admin
    .from('invitados').select('id').eq('partido_id', partido_id)
  if (!pedidos.every(id => miembros.has(id) || (invitadosIds ?? []).some((i: { id: string }) => i.id === id))) {
    return { ok: false, error: 'Hay jugadores que no son de este partido', status: 400, totales: [] }
  }
  if (new Set(pedidos).size !== pedidos.length) {
    return { ok: false, error: 'Hay un jugador repetido', status: 400, totales: [] }
  }
  const invSet = new Set((invitadosIds ?? []).map((i: { id: string }) => i.id))

  // FK on delete set null clears invitados.equipo_id automatically.
  await admin.from('equipos').delete().eq('partido_id', partido_id).eq('club_id', clubId)

  // Retocar equipos ya confirmados no los devuelve a borrador.
  const confirmado = !!(propio as { equipos_confirmados?: boolean }).equipos_confirmados
  const crear = async (nombre: 'A' | 'B' | 'C', color: string, lista: { id: string }[]) => (await admin.from('equipos').insert({
    club_id: clubId, partido_id, nombre, color, confirmado,
    alineacion: (lista ?? []).map(p => p.id),
    formacion: nombre === 'C' ? null : teams.formaciones?.[nombre] ?? null,
    portero_fijo: nombre === 'C' ? false : teams.porteroFijo?.[nombre] ?? false,
  }).select().single()).data
  const tA = await crear('A', 'blanco', teams.equipoA)
  const tB = await crear('B', 'negro', teams.equipoB)
  const tC = teams.equipoC ? await crear('C', 'morado', teams.equipoC) : null

  if (!tA || !tB || (esMinitorneo && !tC)) return { ok: false, error: 'Error creando equipos', totales: [] }

  const makeRows = (list: { id: string }[], equipo_id: string) =>
    list.filter(p => !invSet.has(p.id)).map(p => ({ club_id: clubId, equipo_id, player_id: p.id }))

  const rowsA = makeRows(teams.equipoA ?? [], tA.id)
  const rowsB = makeRows(teams.equipoB ?? [], tB.id)
  const rowsC = esMinitorneo && tC ? makeRows(teams.equipoC ?? [], tC.id) : []

  const filas = [...rowsA, ...rowsB, ...rowsC]
  if (filas.length) {
    const { error } = await admin.from('equipo_jugadores').insert(filas)
    if (error) return { ok: false, error: 'Los equipos quedaron vacíos. Vuelve a guardarlos.', totales: [] }
  }

  const invA = (teams.equipoA ?? []).filter(p => invSet.has(p.id))
  const invB = (teams.equipoB ?? []).filter(p => invSet.has(p.id))
  const invC = esMinitorneo ? (teams.equipoC ?? []).filter(p => invSet.has(p.id)) : []
  await Promise.all([
    ...invA.map(p => admin.from('invitados').update({ equipo_id: tA.id }).eq('id', p.id)),
    ...invB.map(p => admin.from('invitados').update({ equipo_id: tB.id }).eq('id', p.id)),
    ...(tC ? invC.map(p => admin.from('invitados').update({ equipo_id: tC.id }).eq('id', p.id)) : []),
  ])

  return { ok: true, totales: esMinitorneo ? [rowsA.length, rowsB.length, rowsC.length] : [rowsA.length, rowsB.length] }
}
