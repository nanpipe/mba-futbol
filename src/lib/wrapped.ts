// ── MBA Wrapped: el resumen del año ─────────────────────────────────────────
//
// Como el de Spotify: cada jugador ve su año en historias que se pasan con el
// dedo, y al final las del club entero (podios por reconocimiento, la goleada
// del año…). Todo sale de datos que ya existen; no hay tabla nueva.
//
// Esta función es PURA: recibe las filas crudas y devuelve el resumen. La
// llama /api/wrapped, y se puede probar sin base con filas inventadas.
//
// De dónde sale cada cosa:
//   - jugó / ganó / perdió → `rating_events.motivos` (la misma fuente que el
//     rating y el historial: si dijera otra cosa habría dos verdades).
//   - en qué equipo → `equipo_jugadores` + `equipos.nombre` (A = goles_a).
//   - goles → `partidos.goles_a/goles_b`. Los minitorneos van por puntos, no
//     por goles: cuentan para jugados y resultados, no para goleadas.
//   - pulgares → solo CUÁNTOS recibió cada uno. Nunca quién los dio: la
//     votación es anónima y eso no se rompe ni en broma.
//
// El tono es de camerino ("todo vale", palabras del club). Las frases viven
// en la pantalla; acá van los números y los hechos.

import { resultadoDeMotivos, jugoSegunMotivos, type Resultado } from '@/lib/historial'

// ── Entrada ─────────────────────────────────────────────────────────────────

export interface WPartido {
  id: string
  fecha: string                 // YYYY-MM-DD (Colombia)
  tipo: string | null
  goles_a: number | null
  goles_b: number | null
  foto_url: string | null
  /** Cuándo abrieron las inscripciones (ms). null si no se sabe. */
  abre_ms: number | null
}
export interface WEvento { player_id: string; partido_id: string; delta: number; motivos: unknown; rating_after: number | null }
export interface WEquipo { id: string; partido_id: string; nombre: string; color: string | null }
export interface WEquipoJugador { equipo_id: string; player_id: string }
export interface WBadge { player_id: string; partido_id: string | null; badge_id: string }
export interface WPulgar { votado_id: string; value: number }
export interface WInscripcion { player_id: string; partido_id: string; estado: string; created_at: string; added_by: string | null }
export interface WPerfil { id: string; username: string; avatar_url: string | null; created_at?: string | null }
export interface WInvitado { partido_id: string; nombre: string; estado: string }
export interface WBadgeConfig { id: string; emoji: string; nombre: string; signo: string }
/**
 * Una salida de un partido (el jugador se bajó él mismo). Sale del registro
 * de actividad (`baja_partido`): al salirse, la inscripción se BORRA, así que
 * no queda otro rastro.
 */
export interface WBaja { player_id: string; partido_id: string | null; created_at: string }

export interface WEntrada {
  anio: number
  partidos: WPartido[]          // TODOS hasta fin de año (para "tu primer partido")
  eventos: WEvento[]
  equipos: WEquipo[]
  equipoJugadores: WEquipoJugador[]
  badges: WBadge[]
  pulgares: WPulgar[]           // ya filtrados al año
  inscripciones: WInscripcion[]
  perfiles: WPerfil[]
  badgeConfig: WBadgeConfig[]
  bajas: WBaja[]
  invitados: WInvitado[]
}

// ── Salida ──────────────────────────────────────────────────────────────────

export interface WPartidoRef {
  partido_id: string
  fecha: string
  /** Goles de mi equipo y del otro, si fue partido normal con marcador. */
  mios: number | null
  suyos: number | null
  resultado: Resultado | null
  foto_url: string | null
  color: string | null
}
export interface WPersona { username: string; avatar_url: string | null }
export interface WConteo extends WPersona { n: number }

export interface WCorrelacion extends WPersona {
  /** % de victorias con esa persona en tu equipo, y sin ella. */
  pct_con: number
  pct_sin: number
  n_con: number
  n_sin: number
  /** Ganados en cada lado, para decirlo en partidos y no solo en %. */
  g_con: number
  g_sin: number
}

export interface WFacto { clave: string; texto: string; peso: number }

export interface WJugador {
  username: string
  avatar_url: string | null
  jugados: number
  ganados: number
  perdidos: number
  empatados: number
  pct: number | null
  goles_favor: number
  goles_contra: number
  primer: WPartidoRef | null
  peor_goleada: WPartidoRef | null
  mejor_goleada: WPartidoRef | null
  racha_victorias: number
  racha_asistencia: number
  partidos_club: number
  puntaje: {
    inicio: number | null
    fin: number | null
    serie: number[]
    mejor: { fecha: string; delta: number } | null
    peor: { fecha: string; delta: number } | null
  }
  reconocimientos: { id: string; emoji: string; nombre: string; signo: string; n: number }[]
  pulgares: { arriba: number; abajo: number }
  socio: (WPersona & { juntos: number; ganados: number }) | null
  amuleto: WCorrelacion | null
  pavoso: WCorrelacion | null
  nemesis: (WPersona & { perdidas: number; de: number }) | null
  victima: (WPersona & { ganadas: number; de: number }) | null
  espera: number
  inscripcion: { mas_rapida_seg: number; mediana_seg: number; promedio_seg: number; veces: number } | null
  /** Veces que se inscribió y se salió. */
  bajas: number
  /** De esas, cuántas el mismo día del partido desde las 2 PM. */
  bajas_tarde: number
  por_dia: { dia: string; jugados: number; ganados: number; decididos: number }[]
  por_color: { color: string; jugados: number; ganados: number; decididos: number }[]
  factos: WFacto[]
}

export interface WClub {
  partidos: number
  goles: number
  jugadores: number
  podios: { id: string; emoji: string; nombre: string; signo: string; top: WConteo[] }[]
  constantes: WConteo[]
  /** El firme: el que más fue (desempata quien menos se salió). */
  firmes: (WConteo & { bajas: number })[]
  /** El propio pedo: el que más se inscribió y se salió. */
  propio_pedo: WConteo[]
  /** La propia tajada: los que se salieron el día del partido desde las 2 PM. */
  tajada: WConteo[]
  escaladores: (WPersona & { n: number; inicio: number; fin: number })[]
  madrugadores: (WPersona & { n: number })[]       // n = promedio en segundos
  mas_arriba: WConteo[]
  mas_abajo: WConteo[]
  goleada: (WPartidoRef & { ganador: string; perdedor: string }) | null
  mas_goles_partido: (WPartidoRef & { total: number }) | null
  /** Cuentas que se crearon este año. */
  nuevos_jugadores: number
  /** Veces que un invitado jugó (confirmado) y cuántos nombres distintos. */
  invitados_jugaron: number
  invitados_distintos: number
}

// ── Utilidades ──────────────────────────────────────────────────────────────

const MIN_PCT = 5            // partidos decididos para publicar un porcentaje
const MIN_CORRELACION = 4    // partidos en cada lado para comparar "con / sin"

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const diaDe = (fecha: string) => DIAS[new Date(`${fecha}T00:00:00Z`).getUTCDay()] ?? ''
const pct = (g: number, d: number) => (d > 0 ? Math.round((g / d) * 100) : 0)
const r3 = (n: number) => Math.round(n * 1000) / 1000

function mediana(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function topN<T extends { n: number; username: string }>(xs: T[], n = 3, asc = false): T[] {
  return [...xs]
    .filter(x => x.n > 0 || asc)
    .sort((a, b) => (asc ? a.n - b.n : b.n - a.n) || a.username.localeCompare(b.username))
    .slice(0, n)
}

// ── Cálculo ─────────────────────────────────────────────────────────────────

export function calcularWrapped(e: WEntrada): { club: WClub; jugadores: Map<string, WJugador> } {
  const desde = `${e.anio}-01-01`
  const hasta = `${e.anio}-12-31`
  const enAnio = (f: string) => f >= desde && f <= hasta

  const partidoById = new Map(e.partidos.map(p => [p.id, p]))
  const perfil = new Map(e.perfiles.map(p => [p.id, p]))
  const persona = (id: string): WPersona => ({ username: perfil.get(id)?.username ?? '¿?', avatar_url: perfil.get(id)?.avatar_url ?? null })

  // Equipo de cada jugador en cada partido.
  const equipoById = new Map(e.equipos.map(q => [q.id, q]))
  const equipoDe = new Map<string, WEquipo>()               // `${partido}|${player}` → equipo
  const integrantes = new Map<string, string[]>()            // equipo_id → players
  for (const ej of e.equipoJugadores) {
    const q = equipoById.get(ej.equipo_id)
    if (!q) continue
    const k = `${q.partido_id}|${ej.player_id}`
    if (!equipoDe.has(k)) equipoDe.set(k, q)
    const l = integrantes.get(q.id)
    if (l) l.push(ej.player_id); else integrantes.set(q.id, [ej.player_id])
  }

  // Quién jugó cada partido (según el ledger) y con qué resultado.
  const jugo = new Map<string, Map<string, Resultado | null>>()   // partido → player → resultado
  const eventosPorJugador = new Map<string, WEvento[]>()
  for (const ev of e.eventos) {
    const p = partidoById.get(ev.partido_id)
    if (!p) continue
    const l = eventosPorJugador.get(ev.player_id)
    if (l) l.push(ev); else eventosPorJugador.set(ev.player_id, [ev])
    if (!jugoSegunMotivos(ev.motivos)) continue
    let m = jugo.get(ev.partido_id)
    if (!m) { m = new Map(); jugo.set(ev.partido_id, m) }
    m.set(ev.player_id, resultadoDeMotivos(ev.motivos))
  }

  // Partidos del club en el año, en orden, que alguien jugó.
  const partidosAnio = e.partidos
    .filter(p => enAnio(p.fecha) && (jugo.get(p.id)?.size ?? 0) > 0)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id))

  const marcador = (p: WPartido, eq: WEquipo | undefined): { mios: number | null; suyos: number | null } => {
    if (p.tipo === 'minitorneo' || p.goles_a == null || p.goles_b == null || !eq) return { mios: null, suyos: null }
    if (eq.nombre === 'A') return { mios: p.goles_a, suyos: p.goles_b }
    if (eq.nombre === 'B') return { mios: p.goles_b, suyos: p.goles_a }
    return { mios: null, suyos: null }
  }
  const ref = (p: WPartido, playerId: string): WPartidoRef => {
    const eq = equipoDe.get(`${p.id}|${playerId}`)
    return {
      partido_id: p.id, fecha: p.fecha, ...marcador(p, eq),
      resultado: jugo.get(p.id)?.get(playerId) ?? null,
      foto_url: p.foto_url, color: eq?.color ?? null,
    }
  }

  // Reconocimientos por jugador (en el año).
  const cfg = new Map(e.badgeConfig.map(b => [b.id, b]))
  const badgesPorJugador = new Map<string, Map<string, number>>()
  const mvpEn = new Map<string, Set<string>>()   // player → partidos con MVP
  for (const b of e.badges) {
    const p = b.partido_id ? partidoById.get(b.partido_id) : null
    if (!p || !enAnio(p.fecha)) continue
    let m = badgesPorJugador.get(b.player_id)
    if (!m) { m = new Map(); badgesPorJugador.set(b.player_id, m) }
    m.set(b.badge_id, (m.get(b.badge_id) ?? 0) + 1)
    if (b.badge_id === 'mvp') {
      let s = mvpEn.get(b.player_id)
      if (!s) { s = new Set(); mvpEn.set(b.player_id, s) }
      s.add(p.id)
    }
  }

  const pulgaresDe = new Map<string, { arriba: number; abajo: number }>()
  for (const t of e.pulgares) {
    const x = pulgaresDe.get(t.votado_id) ?? { arriba: 0, abajo: 0 }
    if (t.value === 1) x.arriba++; else if (t.value === -1) x.abajo++
    pulgaresDe.set(t.votado_id, x)
  }

  // Inscripciones: espera, y qué tan rápido se inscribió cada uno. Solo las
  // que hizo él mismo (no las que agregó un admin) y dentro de las primeras
  // 72 h de abiertas: una inscripción de antes de abrir es un dato raro.
  const esperaDe = new Map<string, number>()
  const rapidez = new Map<string, number[]>()
  for (const i of e.inscripciones) {
    const p = partidoById.get(i.partido_id)
    if (!p || !enAnio(p.fecha)) continue
    if (i.estado === 'espera') esperaDe.set(i.player_id, (esperaDe.get(i.player_id) ?? 0) + 1)
    if (p.abre_ms == null || (i.added_by && i.added_by !== i.player_id)) continue
    const s = (new Date(i.created_at).getTime() - p.abre_ms) / 1000
    if (!(s >= 0 && s <= 72 * 3600)) continue
    const l = rapidez.get(i.player_id)
    if (l) l.push(s); else rapidez.set(i.player_id, [s])
  }

  // Salidas. "Tarde" = el mismo día del partido (hora Colombia) desde las 2 PM:
  // a esa hora ya no hay quien llegue y el equipo queda corto.
  const bajasDe = new Map<string, number>()
  const tardeDe = new Map<string, number>()
  for (const b of e.bajas) {
    const p = b.partido_id ? partidoById.get(b.partido_id) : null
    const co = new Date(new Date(b.created_at).getTime() - 5 * 3600 * 1000)
    const diaCo = co.toISOString().slice(0, 10)
    if (!enAnio(p ? p.fecha : diaCo)) continue
    bajasDe.set(b.player_id, (bajasDe.get(b.player_id) ?? 0) + 1)
    if (p && diaCo === p.fecha && co.getUTCHours() >= 14) tardeDe.set(b.player_id, (tardeDe.get(b.player_id) ?? 0) + 1)
  }

  const jugadores = new Map<string, WJugador>()
  const idsJugaron = new Set<string>()
  for (const p of partidosAnio) for (const id of jugo.get(p.id)!.keys()) idsJugaron.add(id)

  for (const id of idsJugaron) {
    const mios = partidosAnio.filter(p => jugo.get(p.id)!.has(id))
    const res = (p: WPartido) => jugo.get(p.id)!.get(id) ?? null

    let g = 0, per = 0, emp = 0, gf = 0, gc = 0
    let peor: WPartidoRef | null = null, mejor: WPartidoRef | null = null
    let racha = 0, rachaMax = 0
    for (const p of mios) {
      const r = res(p)
      if (r === 'ganó') g++; else if (r === 'perdió') per++; else if (r === 'empató') emp++
      racha = r === 'ganó' ? racha + 1 : 0
      rachaMax = Math.max(rachaMax, racha)
      const x = ref(p, id)
      if (x.mios != null && x.suyos != null) {
        gf += x.mios; gc += x.suyos
        const dif = x.suyos - x.mios
        if (dif > 0 && (!peor || dif > peor.suyos! - peor.mios! || (dif === peor.suyos! - peor.mios! && x.suyos > peor.suyos!))) peor = x
        if (dif < 0 && (!mejor || -dif > mejor.mios! - mejor.suyos! || (-dif === mejor.mios! - mejor.suyos! && x.mios > mejor.mios!))) mejor = x
      }
    }
    const decididos = g + per + emp

    // Racha de asistencia: partidos del club seguidos que jugó.
    let asis = 0, asisMax = 0
    for (const p of partidosAnio) { asis = jugo.get(p.id)!.has(id) ? asis + 1 : 0; asisMax = Math.max(asisMax, asis) }

    // Primer partido con la app: el más viejo que jugó, de cualquier año.
    let primer: WPartidoRef | null = null
    for (const ev of eventosPorJugador.get(id) ?? []) {
      if (!jugoSegunMotivos(ev.motivos)) continue
      const p = partidoById.get(ev.partido_id)!
      if (!primer || p.fecha < primer.fecha) primer = ref(p, id)
    }

    // Puntaje en el año.
    const evAnio = (eventosPorJugador.get(id) ?? [])
      .filter(ev => enAnio(partidoById.get(ev.partido_id)!.fecha) && typeof ev.rating_after === 'number')
      .sort((a, b) => partidoById.get(a.partido_id)!.fecha.localeCompare(partidoById.get(b.partido_id)!.fecha))
    const serie = evAnio.map(ev => ev.rating_after as number)
    let mejorDia: { fecha: string; delta: number } | null = null
    let peorDia: { fecha: string; delta: number } | null = null
    for (const ev of evAnio) {
      const f = partidoById.get(ev.partido_id)!.fecha
      if (ev.delta > 0 && (!mejorDia || ev.delta > mejorDia.delta)) mejorDia = { fecha: f, delta: r3(ev.delta) }
      if (ev.delta < 0 && (!peorDia || ev.delta < peorDia.delta)) peorDia = { fecha: f, delta: r3(ev.delta) }
    }
    const inicio = evAnio.length ? r3((evAnio[0].rating_after as number) - evAnio[0].delta) : null
    const fin = serie.length ? serie[serie.length - 1] : null

    // Compañeros y rivales.
    const juntos = new Map<string, { n: number; g: number }>()
    const contra = new Map<string, { n: number; perdidas: number; ganadas: number }>()
    for (const p of mios) {
      const eq = equipoDe.get(`${p.id}|${id}`)
      if (!eq) continue
      const r = res(p)
      const jugaron = jugo.get(p.id)!
      for (const q of e.equipos.filter(x => x.partido_id === p.id)) {
        for (const otro of integrantes.get(q.id) ?? []) {
          if (otro === id || !jugaron.has(otro)) continue
          if (q.id === eq.id) {
            const x = juntos.get(otro) ?? { n: 0, g: 0 }
            x.n++; if (r === 'ganó') x.g++
            juntos.set(otro, x)
          } else {
            const x = contra.get(otro) ?? { n: 0, perdidas: 0, ganadas: 0 }
            x.n++; if (r === 'perdió') x.perdidas++; if (r === 'ganó') x.ganadas++
            contra.set(otro, x)
          }
        }
      }
    }
    let socio: WJugador['socio'] = null
    for (const [otro, x] of juntos) {
      if (!socio || x.n > socio.juntos || (x.n === socio.juntos && x.g > socio.ganados)) socio = { ...persona(otro), juntos: x.n, ganados: x.g }
    }
    let nemesis: WJugador['nemesis'] = null
    let victima: WJugador['victima'] = null
    for (const [otro, x] of contra) {
      if (x.n < MIN_CORRELACION) continue
      if (x.perdidas > 0 && (!nemesis || x.perdidas / x.n > nemesis.perdidas / nemesis.de || (x.perdidas / x.n === nemesis.perdidas / nemesis.de && x.n > nemesis.de)))
        nemesis = { ...persona(otro), perdidas: x.perdidas, de: x.n }
      if (x.ganadas > 0 && (!victima || x.ganadas / x.n > victima.ganadas / victima.de || (x.ganadas / x.n === victima.ganadas / victima.de && x.n > victima.de)))
        victima = { ...persona(otro), ganadas: x.ganadas, de: x.n }
    }

    // Amuleto y pavoso: con quién en tu equipo ganas mucho más (o menos) que
    // sin él. Solo partidos decididos, y con muestra en los dos lados.
    const decidido = mios.filter(p => res(p) !== null && equipoDe.has(`${p.id}|${id}`))
    let amuleto: WCorrelacion | null = null, pavoso: WCorrelacion | null = null
    for (const otro of juntos.keys()) {
      let nc = 0, gcn = 0, ns = 0, gs = 0
      for (const p of decidido) {
        const conEl = equipoDe.get(`${p.id}|${otro}`)?.id === equipoDe.get(`${p.id}|${id}`)?.id && jugo.get(p.id)!.has(otro)
        if (conEl) { nc++; if (res(p) === 'ganó') gcn++ } else { ns++; if (res(p) === 'ganó') gs++ }
      }
      if (nc < MIN_CORRELACION || ns < MIN_CORRELACION) continue
      const c: WCorrelacion = { ...persona(otro), pct_con: pct(gcn, nc), pct_sin: pct(gs, ns), n_con: nc, n_sin: ns, g_con: gcn, g_sin: gs }
      const lift = c.pct_con - c.pct_sin
      if (lift >= 15 && (!amuleto || lift > amuleto.pct_con - amuleto.pct_sin)) amuleto = c
      if (lift <= -15 && (!pavoso || lift < pavoso.pct_con - pavoso.pct_sin)) pavoso = c
    }

    // Por día y por color de camiseta.
    const agrupar = (clave: (p: WPartido) => string | null) => {
      const m = new Map<string, { jugados: number; ganados: number; decididos: number }>()
      for (const p of mios) {
        const k = clave(p)
        if (!k) continue
        const x = m.get(k) ?? { jugados: 0, ganados: 0, decididos: 0 }
        x.jugados++
        const r = res(p)
        if (r) x.decididos++
        if (r === 'ganó') x.ganados++
        m.set(k, x)
      }
      return m
    }
    const por_dia = [...agrupar(p => diaDe(p.fecha))].map(([dia, x]) => ({ dia, ...x })).sort((a, b) => b.jugados - a.jugados)
    const por_color = [...agrupar(p => equipoDe.get(`${p.id}|${id}`)?.color ?? null)].map(([color, x]) => ({ color, ...x })).sort((a, b) => b.jugados - a.jugados)

    const bm = badgesPorJugador.get(id)
    const reconocimientos = bm
      ? [...bm].map(([bid, n]) => {
          const c = cfg.get(bid)
          return { id: bid, emoji: c?.emoji ?? '🏅', nombre: c?.nombre ?? bid, signo: c?.signo ?? 'neutral', n }
        }).sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre))
      : []

    const rap = rapidez.get(id)
    const inscripcion = rap && rap.length >= 3
      ? {
          mas_rapida_seg: Math.round(Math.min(...rap)),
          mediana_seg: Math.round(mediana(rap)),
          promedio_seg: Math.round(rap.reduce((a, b) => a + b, 0) / rap.length),
          veces: rap.length,
        }
      : null

    // MVP y resultado: ¿tu equipo gana cuando la rompes?
    const mvps = [...(mvpEn.get(id) ?? [])]
    const mvpGanados = mvps.filter(pid => jugo.get(pid)?.get(id) === 'ganó').length

    const j: WJugador = {
      ...persona(id),
      jugados: mios.length, ganados: g, perdidos: per, empatados: emp,
      pct: decididos >= MIN_PCT ? pct(g, decididos) : null,
      goles_favor: gf, goles_contra: gc,
      primer, peor_goleada: peor, mejor_goleada: mejor,
      racha_victorias: rachaMax, racha_asistencia: asisMax, partidos_club: partidosAnio.length,
      puntaje: { inicio, fin, serie, mejor: mejorDia, peor: peorDia },
      reconocimientos,
      pulgares: pulgaresDe.get(id) ?? { arriba: 0, abajo: 0 },
      socio, amuleto, pavoso, nemesis, victima,
      espera: esperaDe.get(id) ?? 0,
      inscripcion, por_dia, por_color,
      bajas: bajasDe.get(id) ?? 0,
      bajas_tarde: tardeDe.get(id) ?? 0,
      factos: [],
    }
    j.factos = factosDe(j, { mvps: mvps.length, mvpGanados })
    jugadores.set(id, j)
  }

  // ── Club ──
  let goles = 0
  let goleada: WClub['goleada'] = null
  let masGoles: WClub['mas_goles_partido'] = null
  for (const p of partidosAnio) {
    if (p.tipo === 'minitorneo' || p.goles_a == null || p.goles_b == null) continue
    goles += p.goles_a + p.goles_b
    const dif = Math.abs(p.goles_a - p.goles_b)
    const qs = e.equipos.filter(q => q.partido_id === p.id)
    const ganaA = p.goles_a > p.goles_b
    const qa = qs.find(q => q.nombre === 'A'), qb = qs.find(q => q.nombre === 'B')
    const nom = (q?: WEquipo) => (q?.color ? q.color : q?.nombre ?? '')
    const base: WPartidoRef = { partido_id: p.id, fecha: p.fecha, mios: Math.max(p.goles_a, p.goles_b), suyos: Math.min(p.goles_a, p.goles_b), resultado: null, foto_url: p.foto_url, color: null }
    if (dif > 0 && (!goleada || dif > goleada.mios! - goleada.suyos! || (dif === goleada.mios! - goleada.suyos! && Math.max(p.goles_a, p.goles_b) > goleada.mios!)))
      goleada = { ...base, ganador: nom(ganaA ? qa : qb), perdedor: nom(ganaA ? qb : qa) }
    const total = p.goles_a + p.goles_b
    if (!masGoles || total > masGoles.total) masGoles = { ...base, total }
  }

  const todos = [...jugadores.entries()]
  const anioIds = new Set(partidosAnio.map(p => p.id))
  const invitadosAnio = e.invitados.filter(i => i.estado === 'confirmado' && anioIds.has(i.partido_id))
  const podios = e.badgeConfig.map(b => ({
    ...b,
    top: topN(todos.map(([id]) => ({ ...persona(id), n: badgesPorJugador.get(id)?.get(b.id) ?? 0 }))),
  })).filter(p => p.top.length > 0)

  const conPuntaje = todos.filter(([, j]) => j.puntaje.inicio != null && j.puntaje.fin != null)
  const escaladores = conPuntaje
    .map(([, j]) => ({ username: j.username, avatar_url: j.avatar_url, n: r3(j.puntaje.fin! - j.puntaje.inicio!), inicio: j.puntaje.inicio!, fin: j.puntaje.fin! }))
    .filter(x => x.n > 0)
    .sort((a, b) => b.n - a.n || a.username.localeCompare(b.username))
    .slice(0, 3)
  const madrugadores = todos
    // Más de 10 partidos (pedido del club): con pocos, uno que se anotó rápido
    // dos veces le gana a quien lo hace todas las semanas.
    .filter(([, j]) => j.jugados > 10 && j.inscripcion && j.inscripcion.veces >= 5)
    .map(([, j]) => ({ username: j.username, avatar_url: j.avatar_url, n: j.inscripcion!.promedio_seg }))
    .sort((a, b) => a.n - b.n || a.username.localeCompare(b.username))
    .slice(0, 3)

  const club: WClub = {
    partidos: partidosAnio.length,
    goles,
    jugadores: jugadores.size,
    podios,
    constantes: topN(todos.map(([, j]) => ({ username: j.username, avatar_url: j.avatar_url, n: j.jugados }))),
    firmes: todos
      .map(([, j]) => ({ username: j.username, avatar_url: j.avatar_url, n: j.jugados, bajas: j.bajas }))
      .filter(x => x.n > 0)
      .sort((a, b) => b.n - a.n || a.bajas - b.bajas || a.username.localeCompare(b.username))
      .slice(0, 3),
    // Se puede salir de todo sin haber jugado nunca: por eso estos dos se
    // cuentan sobre las salidas y no sobre `jugadores`.
    propio_pedo: topN([...bajasDe].map(([id, n]) => ({ ...persona(id), n }))),
    tajada: topN([...tardeDe].map(([id, n]) => ({ ...persona(id), n }))),
    escaladores,
    madrugadores,
    mas_arriba: topN(todos.map(([, j]) => ({ username: j.username, avatar_url: j.avatar_url, n: j.pulgares.arriba }))),
    mas_abajo: topN(todos.map(([, j]) => ({ username: j.username, avatar_url: j.avatar_url, n: j.pulgares.abajo }))),
    goleada,
    mas_goles_partido: masGoles,
    nuevos_jugadores: e.perfiles.filter(p => (p.created_at ?? '').slice(0, 4) === String(e.anio)).length,
    invitados_jugaron: invitadosAnio.length,
    invitados_distintos: new Set(invitadosAnio.map(i => i.nombre.trim().toLowerCase())).size,
  }

  return { club, jugadores }
}

// ── Factos curiosos ─────────────────────────────────────────────────────────
//
// Frases con números de verdad, ordenadas por qué tanto sorprenden (`peso`).
// La pantalla muestra las mejores. Ninguna se inventa: si no hay muestra
// suficiente, el facto no sale.

function seg(s: number): string {
  if (s < 60) return `${Math.round(s)} segundos`
  if (s < 3600) return `${Math.round(s / 60)} minutos`
  const h = Math.round(s / 360) / 10
  return `${h} horas`
}

function factosDe(j: WJugador, x: { mvps: number; mvpGanados: number }): WFacto[] {
  const f: WFacto[] = []
  const P = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

  // Día de la semana.
  const dias = j.por_dia.filter(d => d.decididos >= MIN_CORRELACION)
  if (dias.length >= 2) {
    const s = [...dias].sort((a, b) => pct(b.ganados, b.decididos) - pct(a.ganados, a.decididos))
    const a = s[0], b = s[s.length - 1]
    const dif = pct(a.ganados, a.decididos) - pct(b.ganados, b.decididos)
    if (dif >= 15) f.push({ clave: 'dia', peso: dif, texto: `Los ${a.dia} ganas el ${pct(a.ganados, a.decididos)}% (${a.ganados} de ${a.decididos}). Los ${b.dia}, el ${pct(b.ganados, b.decididos)}% (${b.ganados} de ${b.decididos}). Ya sabes qué día no ir.` })
  }

  // Color de camiseta.
  const colores = j.por_color.filter(c => c.decididos >= MIN_CORRELACION)
  if (colores.length >= 2) {
    const s = [...colores].sort((a, b) => pct(b.ganados, b.decididos) - pct(a.ganados, a.decididos))
    const a = s[0], b = s[s.length - 1]
    const dif = pct(a.ganados, a.decididos) - pct(b.ganados, b.decididos)
    if (dif >= 15) f.push({ clave: 'color', peso: dif, texto: `De ${a.color} ganas el ${pct(a.ganados, a.decididos)}% (${a.ganados} de ${a.decididos}); de ${b.color}, el ${pct(b.ganados, b.decididos)}% (${b.ganados} de ${b.decididos}). La camiseta sí juega.` })
  }

  if (j.amuleto) f.push({ clave: 'amuleto', peso: j.amuleto.pct_con - j.amuleto.pct_sin + 10, texto: `Con ${j.amuleto.username} en tu equipo ganas el ${j.amuleto.pct_con}% (${j.amuleto.g_con} de ${j.amuleto.n_con}). Sin él, el ${j.amuleto.pct_sin}% (${j.amuleto.g_sin} de ${j.amuleto.n_sin}). Invítalo a todo.` })
  if (j.pavoso) f.push({ clave: 'pavoso', peso: j.pavoso.pct_sin - j.pavoso.pct_con + 10, texto: `Con ${j.pavoso.username} en tu equipo ganas el ${j.pavoso.pct_con}% (${j.pavoso.g_con} de ${j.pavoso.n_con}). Sin él, el ${j.pavoso.pct_sin}% (${j.pavoso.g_sin} de ${j.pavoso.n_sin}). No es personal… o sí.` })

  if (x.mvps >= 2) {
    const p = pct(x.mvpGanados, x.mvps)
    f.push({ clave: 'mvp', peso: Math.abs(p - 50), texto: p >= 50
      ? `De las ${x.mvps} veces que fuiste MVP, tu equipo ganó ${x.mvpGanados}. Cuando la rompes, se nota.`
      : `Fuiste MVP ${x.mvps} veces y tu equipo ganó solo ${x.mvpGanados}. Jugaste solo, papá.` })
  }

  if (j.inscripcion) {
    f.push({ clave: 'rapido', peso: j.inscripcion.mas_rapida_seg < 60 ? 30 : 8, texto: `Tu inscripción más rápida: ${seg(j.inscripcion.mas_rapida_seg)} después de abrir. En promedio te inscribes a los ${seg(j.inscripcion.promedio_seg)}.` })
  }

  if (j.bajas >= 2) f.push({ clave: 'bajas', peso: j.bajas * 4, texto: `Te inscribiste y te saliste ${j.bajas} veces${j.bajas_tarde ? ` (${j.bajas_tarde} el mismo día, después de las 2 PM)` : ''}. El grupo lo recuerda.` })
  if (j.espera >= 2) f.push({ clave: 'espera', peso: j.espera * 3, texto: `Quedaste ${P(j.espera, 'vez', 'veces')} en lista de espera. Pon alarma.` })

  if (j.jugados >= MIN_PCT && j.goles_favor + j.goles_contra > 0) {
    const gf = Math.round((j.goles_favor / j.jugados) * 10) / 10
    const gc = Math.round((j.goles_contra / j.jugados) * 10) / 10
    f.push({ clave: 'goles', peso: Math.abs(gf - gc) * 6, texto: `Contigo en la cancha tu equipo metió ${gf} goles por partido y recibió ${gc}.` })
  }

  if (j.racha_asistencia >= 4) f.push({ clave: 'asistencia', peso: j.racha_asistencia * 2, texto: `Jugaste ${j.racha_asistencia} partidos seguidos sin faltar. Eso es compromiso (o no tienes plan).` })

  if (j.victima) f.push({ clave: 'victima', peso: pct(j.victima.ganadas, j.victima.de) / 3, texto: `A ${j.victima.username} le ganaste ${j.victima.ganadas} de ${j.victima.de} veces que te lo cruzaste. Es tu cliente.` })

  return f.sort((a, b) => b.peso - a.peso)
}
