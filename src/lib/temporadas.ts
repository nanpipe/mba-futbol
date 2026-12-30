import type { createAdminClient } from '@/lib/supabase/admin'
import { fichaDeEventos } from '@/lib/historial'
import { agruparBadges, type BadgeAgrupado } from '@/lib/categorias'
import { fechaColombia } from '@/lib/promoHora'
import { leerTodo } from '@/lib/paginar'
import { temporadaDesde } from '@/lib/temporada'

// ── Números de un jugador, año por año ──────────────────────────────────────
//
// Cada año arranca en ceros (el club lo pidió así desde 2027): la tarjeta de
// "Yo" muestra solo el año en curso, y lo de antes queda en una sección por
// año más un histórico. Una sola función para el perfil y la ficha del panel,
// así las dos pantallas no se contradicen.
//
// El año de un partido es el de su fecha. Partidos, ganados, perdidos y
// empatados salen de `rating_events` (lo que de verdad se jugó, igual que la
// ficha del historial); goles y asistencias de `goles`; premios de
// `player_badges` por la fecha de su partido. El puntaje con que cerró un año
// pasado sale del registro que deja el SQL que abre la temporada siguiente
// (`activity_log`, acción `cierre_temporada_<año>`).

export interface AnioJugador {
  anio: number
  jugados: number
  ganados: number
  perdidos: number
  empatados: number
  goles: number
  asistencias: number
  premios: number
  premios_detalle: BadgeAgrupado[]
  /** Puntaje con que cerró ese año (null en el año en curso o si no quedó registro). */
  puntaje_cierre: number | null
}

export interface TemporadasJugador {
  actual: number
  /** Del más reciente al más viejo; el año en curso siempre está, aunque vaya en ceros. */
  anios: AnioJugador[]
  historico: Omit<AnioJugador, 'anio' | 'puntaje_cierre'> & { anios: number }
}

const vacio = (anio: number): AnioJugador => ({
  anio, jugados: 0, ganados: 0, perdidos: 0, empatados: 0, goles: 0, asistencias: 0,
  premios: 0, premios_detalle: [], puntaje_cierre: null,
})

const anioDe = (fecha: string | null | undefined) => (fecha ? Number(fecha.slice(0, 4)) : NaN)

export async function temporadasDeJugador(
  admin: ReturnType<typeof createAdminClient>,
  clubId: string,
  playerId: string,
  username: string,
): Promise<TemporadasJugador> {
  const hoy = fechaColombia()
  // El año en curso es el de la temporada abierta: el SQL de la temporada 2027
  // se corre en diciembre, y desde ahí la tarjeta ya debe ir en ceros aunque el
  // calendario todavía diga 2026.
  const desde = await temporadaDesde(admin, clubId)
  const actual = Math.max(Number(hoy.slice(0, 4)), desde ? Number(desde.slice(0, 4)) : 0)

  type Ev = { motivos: unknown; partidos: { fecha: string } }
  type Gol = { goles: number; asistencias: number; partidos: { fecha: string; jugado: boolean | null } }
  type Bad = { badge_id: string; badge_emoji: string; badge_nombre: string; earned_at: string | null; partidos: { fecha: string } | null }
  type Cierre = { accion: string; detalles: Record<string, unknown> | null }

  const [eventos, goles, badges, cierres] = await Promise.all([
    leerTodo<Ev>((d, h) => admin.from('rating_events')
      .select('id, motivos, partidos!inner(fecha)')
      .eq('club_id', clubId).eq('player_id', playerId)
      .lt('partidos.fecha', hoy)
      .order('id').range(d, h)),
    leerTodo<Gol>((d, h) => admin.from('goles')
      .select('partido_id, goles, asistencias, partidos!inner(fecha, jugado)')
      .eq('club_id', clubId).eq('player_id', playerId)
      .order('partido_id').range(d, h)),
    leerTodo<Bad>((d, h) => admin.from('player_badges')
      .select('id, badge_id, badge_emoji, badge_nombre, earned_at, partidos(fecha)')
      .eq('club_id', clubId).eq('player_id', playerId)
      .order('id').range(d, h)),
    admin.from('activity_log')
      .select('accion, detalles')
      .eq('club_id', clubId)
      .like('accion', 'cierre_temporada_%')
      .then(r => (r.data ?? []) as Cierre[]),
  ])

  const porAnio = new Map<number, AnioJugador>()
  const de = (a: number) => { let x = porAnio.get(a); if (!x) { x = vacio(a); porAnio.set(a, x) } return x }
  de(actual)

  const evPorAnio = new Map<number, Ev[]>()
  for (const e of eventos) {
    const a = anioDe(e.partidos?.fecha); if (!Number.isFinite(a)) continue
    const l = evPorAnio.get(a) ?? []; l.push(e); evPorAnio.set(a, l)
  }
  for (const [a, l] of evPorAnio) {
    const f = fichaDeEventos(l)
    if (!f.jugados) continue
    Object.assign(de(a), { jugados: f.jugados, ganados: f.ganados, perdidos: f.perdidos, empatados: f.empatados })
  }

  for (const g of goles) {
    if (g.partidos?.jugado === false) continue
    const a = anioDe(g.partidos?.fecha); if (!Number.isFinite(a)) continue
    const x = de(a); x.goles += g.goles ?? 0; x.asistencias += g.asistencias ?? 0
  }

  const badPorAnio = new Map<number, Bad[]>()
  for (const b of badges) {
    const a = anioDe(b.partidos?.fecha ?? b.earned_at); if (!Number.isFinite(a)) continue
    const l = badPorAnio.get(a) ?? []; l.push(b); badPorAnio.set(a, l)
  }
  for (const [a, l] of badPorAnio) {
    const x = de(a)
    x.premios = l.length
    x.premios_detalle = agruparBadges(l.map(b => ({ badge_id: b.badge_id, badge_emoji: b.badge_emoji, badge_nombre: b.badge_nombre })))
  }

  for (const c of cierres) {
    const a = Number(c.accion.replace('cierre_temporada_', ''))
    const v = c.detalles?.[username]
    if (Number.isFinite(a) && a < actual && v != null && Number.isFinite(Number(v))) de(a).puntaje_cierre = Number(v)
  }

  const anios = [...porAnio.values()].sort((x, y) => y.anio - x.anio)
  const todos = badges.map(b => ({ badge_id: b.badge_id, badge_emoji: b.badge_emoji, badge_nombre: b.badge_nombre }))
  const historico = {
    anios: anios.filter(x => x.jugados || x.premios || x.goles || x.asistencias).length,
    jugados: anios.reduce((s, x) => s + x.jugados, 0),
    ganados: anios.reduce((s, x) => s + x.ganados, 0),
    perdidos: anios.reduce((s, x) => s + x.perdidos, 0),
    empatados: anios.reduce((s, x) => s + x.empatados, 0),
    goles: anios.reduce((s, x) => s + x.goles, 0),
    asistencias: anios.reduce((s, x) => s + x.asistencias, 0),
    premios: todos.length,
    premios_detalle: agruparBadges(todos),
  }
  return { actual, anios, historico }
}
