import { moduloActivoClub, moduloApagado } from '@/lib/modulosServidor'
import { MODULO_KEYS, type ModuloKey } from '@/lib/modulos'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { safeError, isUUID, isString, isSingleLine, isEmail, isDate, isIntInRange } from '@/lib/validation'
import { internalFetch } from '@/lib/internalFetch'
import { logActivity } from '@/lib/activityLog'
import { sendTestEmail, sendAperturaEmail, sendRecuperacionEmail, sendMudanzaEmails, APP_URL } from '@/lib/email'
import { abrirEvaluaciones, guardarResultado, traeResultado, contarConfirmados } from '@/lib/partidoCierre'
import { calcularVentanaPartido, minimoAutoJugado } from '@/lib/partidos'
import { fechaColombia } from '@/lib/promoHora'
import { getClientIp, isRateLimited } from '@/lib/rateLimit'
import { miembroActual } from '@/lib/miembro'
import { AUSENCIA_MAX_DIAS, ausenteEn } from '@/lib/ausencia'
import { resumenAsistencia } from '@/lib/asistencia'
import { getClubNombre } from '@/lib/club'
import { isPosicion } from '@/lib/posiciones'
import { GAME_CONFIG_KEYS } from '@/lib/gameConfig'
import { NOTIF_CHANNEL_KEYS } from '@/lib/notifications'
import { revertMatchRatings, applyMatchRatings } from '@/lib/rating'
import { tallyAndAssign } from '@/app/api/evaluaciones/route'
import { RECO_CONFIG_KEYS, quorumDeSettings } from '@/lib/reconocimientos'
import { FALTAS_CONFIG_KEYS, getFaltasGap } from '@/lib/faltas'
import { recalcularRatings } from '@/lib/recalcularRatings'
import { avisarBadgeRemovido } from '@/lib/notifyBadge'
import { sanitizeBadges, parseBadges, BADGES_SETTING_KEY } from '@/lib/categorias'
import { sanitizeTiers, parseTiers, TIERS_SETTING_KEY } from '@/lib/tier'
import { leerTodo } from '@/lib/paginar'
import {
  calcularSaldo, calcularRanking,
  type Movimiento, type TipoMovimiento, type AporteMatch, type Participacion,
} from '@/lib/fondo'
import { aporteDeSettings, FONDO_CONFIG_KEYS } from '@/lib/fondoConfig'
import { sincronizarAlineacion } from '@/lib/alineacion'
import { cancelarInvitadosDe } from '@/lib/invitados'
import { TEMA_KEY, TEMA_DEFAULT, parseTema } from '@/lib/tema'
import { olvidarTemaClub } from '@/lib/temaServidor'
import {
  RECURRENCIA_KEY, parsePlantillas, diaDeFecha, nombreDia, DIAS_SEMANA, MAX_PLANTILLAS,
} from '@/lib/recurrencia'
import { randomUUID } from 'crypto'

export const dynamic = 'force-dynamic'

const SUPERADMIN_ONLY = new Set(['eliminar_jugador', 'enviar_recuperacion', 'recalcular_ratings', 'guardar_tema', 'disparar_cron', 'aviso_mudanza'])

// Acciones que solo existen si el club tiene el módulo prendido.
const MODULO_DE_ACCION: Record<string, ModuloKey> = {
  fondo_partido: 'usar_fondo', fondo_gasto: 'usar_fondo', fondo_ajuste: 'usar_fondo', fondo_borrar: 'usar_fondo',
  abrir_evaluaciones: 'usar_votacion', quitar_badge: 'usar_votacion', restaurar_badge: 'usar_votacion',
  recalcular_partido: 'usar_rating', recalcular_ratings: 'usar_rating',
}
const PRIVILEGED_ROLES = new Set(['admin', 'superadmin'])
const isPrivileged = (role: string | undefined | null) => PRIVILEGED_ROLES.has(role ?? '')
const ERR_PRIVILEGED = () => NextResponse.json({ error: 'No se puede aplicar esta acción a un administrador o superadmin' }, { status: 403 })

// Audit-log IP. Proxy-set value only — the first x-forwarded-for entry is
// whatever the caller chose to send.
function getIP(req: NextRequest) {
  const ip = getClientIp(req)
  return ip === 'unknown' ? null : ip
}

/**
 * Borra el perfil de ESTE club. La cuenta de Auth es de la persona, no del club:
 * solo se borra si no le queda ningún otro perfil ni es operador de la plataforma.
 */
async function borrarPerfil(
  admin: ReturnType<typeof createAdminClient>, clubId: string, playerId: string, userId: string
): Promise<{ message: string; code?: string } | null> {
  const { error } = await admin.from('profiles').delete().eq('id', playerId).eq('club_id', clubId)
  if (error) return error

  const [otros, operador] = await Promise.all([
    admin.from('profiles').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    admin.from('plataforma_operadores').select('user_id').eq('user_id', userId).maybeSingle(),
  ])
  // Ante la duda la cuenta se queda: una cuenta de más se puede borrar después.
  if (otros.error || operador.error || otros.count !== 0 || operador.data) return null
  return (await admin.auth.admin.deleteUser(userId)).error
}

// ── Fondo: validación compartida por las cuatro acciones ─────────────────
const FONDO_MONTO_MAX = 50_000_000
const FONDO_CONCEPTO_MAX = 120
const ERR_CONCEPTO = () => NextResponse.json({ error: 'Concepto inválido (1 a 120 caracteres, en una línea)' }, { status: 400 })
const ERR_ENCARGADO = () => NextResponse.json({ error: 'Encargado inválido' }, { status: 400 })

/** Concepto opcional: vacío → null. `false` si no es válido. */
function limpiarConcepto(v: unknown): string | null | false {
  if (v == null || v === '') return null
  if (!isSingleLine(v, 1, FONDO_CONCEPTO_MAX)) return false
  return (v as string).trim()
}

/**
 * Encargado opcional, comprobado contra el club. Sin esto un uuid de otro club
 * quedaría guardado en nuestras filas: el cliente service-role se salta RLS, así
 * que cada id que llega del navegador se comprueba acá o no se comprueba nunca.
 */
async function resolverEncargado(
  admin: ReturnType<typeof createAdminClient>, clubId: string, v: unknown
): Promise<string | null | false> {
  if (v == null || v === '') return null
  if (!isUUID(v)) return false
  const { data } = await admin.from('profiles')
    .select('id').eq('id', v as string).eq('club_id', clubId).maybeSingle()
  return data ? (v as string) : false
}

// ── GET /api/admin?accion=logs|pendientes ─────────────────────────────────────
export async function GET(req: NextRequest) {
  const m = await miembroActual(req, { rol: 'admin' })
  if (!m.ok) return m.res
  const { yo } = m
  const clubId = yo.club_id
  const admin = createAdminClient()
  const accion = req.nextUrl.searchParams.get('accion')

  if (accion === 'logs') {
    const since = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString() // last 10 days
    const { data } = await admin
      .from('activity_log')
      .select('id, user_id, username, accion, detalles, ip, created_at')
      .eq('club_id', clubId)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(500)
    return NextResponse.json({ ok: true, logs: data ?? [] })
  }

  if (accion === 'pendientes') {
    const { data } = await admin
      .from('profiles')
      .select('id, username, email, created_at, ip_registro')
      .eq('club_id', clubId)
      .eq('aprobado', false)
      .neq('role', 'admin')
      .order('created_at', { ascending: false })
    return NextResponse.json({ ok: true, pendientes: data ?? [] })
  }

  // La lista del panel. Va por el servidor porque el navegador ya no puede leer
  // `email` ni `ip_registro`.
  if (accion === 'jugadores') {
    let fallo: unknown = null
    const jugadores = await leerTodo(async (d, h) => {
      const res = await admin
        .from('profiles')
        .select('id, username, email, role, baneado, aprobado, uniform, fecha_liberacion, razon_ban, ip_registro, created_at, avatar_url, habilidad, ausente_desde, ausente_hasta')
        .eq('club_id', clubId)
        .order('created_at', { ascending: false }).order('id')
        .range(d, h)
      if (res.error) fallo = res.error
      return res
    })
    // Media lista con cara de completa es peor que un error.
    if (fallo) return NextResponse.json({ error: safeError(fallo) }, { status: 500 })
    return NextResponse.json({ ok: true, jugadores })
  }

  if (accion === 'push_subs') {
    // Which players have push enabled. Read with the service role because the
    // RLS policy on push_subscriptions is own-row only.
    const { data } = await admin
      .from('push_subscriptions').select('player_id').eq('club_id', clubId)
    const ids = [...new Set((data ?? []).map((s: { player_id: string }) => s.player_id))]
    return NextResponse.json({ ok: true, player_ids: ids })
  }

  // The match the admins still owe a close-out for: over (kickoff + 1h), from
  // the last few days, and either unanswered or played without a score.
  if (accion === 'cierre_pendiente') {
    const now = new Date()
    const { data, error } = await admin
      .from('partidos')
      .select('id, fecha, dia_semana, hora, cupos_total, tipo, jugado, resultado, foto_url, evaluaciones_abiertas')
      .eq('club_id', clubId)
      .gte('fecha', fechaColombia(new Date(now.getTime() - 3 * 86400000)))
      .lte('fecha', fechaColombia(now))
      .order('fecha', { ascending: false })
    if (error) {
      console.error('[admin] cierre_pendiente:', error.message)
      return NextResponse.json({ ok: true, partido: null })
    }
    type Row = { id: string; fecha: string; hora: string | null; cupos_total: number; jugado: boolean | null; resultado: string | null }
    const partido = ((data ?? []) as Row[]).find(p =>
      now >= calcularVentanaPartido(p, now).termina &&
      (p.jugado === null || (p.jugado === true && !p.resultado))
    )
    if (!partido) return NextResponse.json({ ok: true, partido: null })
    const confirmados = await contarConfirmados(admin, partido.id)
    return NextResponse.json({ ok: true, partido, confirmados, auto_jugado_min: minimoAutoJugado(partido.cupos_total) })
  }

  // Ficha de un jugador para el panel: lo mismo que ve él en su perfil, más el
  // historial de rating, que es lo que un admin necesita para responder "¿por
  // qué este está en 3.48?". Va por el servidor y no por el cliente para que
  // quede filtrado por club en un solo lugar.
  if (accion === 'perfil_jugador') {
    const playerId = req.nextUrl.searchParams.get('player_id')
    if (!isUUID(playerId)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })

    const { data: perfil } = await admin
      .from('profiles')
      .select('id, username, email, avatar_url, created_at, posicion, posiciones, habilidad, role, uniform, aprobado, baneado, ausente_desde, ausente_hasta')
      .eq('club_id', clubId)
      .eq('id', playerId)
      .maybeSingle()
    if (!perfil) return NextResponse.json({ error: 'Jugador no encontrado' }, { status: 404 })

    const hoy = fechaColombia()
    const [badgesRes, partidosRes, insRes] = await Promise.all([
      admin
        .from('player_badges')
        .select('badge_id, badge_emoji, badge_nombre, votos, earned_at, partidos(fecha)')
        .eq('club_id', clubId)
        .eq('player_id', playerId)
        .order('earned_at', { ascending: false }),
      // Solo los que se jugaron: faltar a uno que se canceló no es faltar.
      admin
        .from('partidos')
        .select('id, fecha, jugado')
        .eq('club_id', clubId)
        .lte('fecha', hoy)
        .order('fecha', { ascending: false }),
      admin
        .from('inscripciones')
        .select('partido_id, estado')
        .eq('club_id', clubId)
        .eq('player_id', playerId),
    ])

    type BadgeRow = {
      badge_id: string; badge_emoji: string; badge_nombre: string
      votos: number | null; earned_at: string | null
      partidos: { fecha: string } | null
    }

    const jugables = ((partidosRes.data ?? []) as { id: string; fecha: string; jugado: boolean | null }[])
      .filter(p => p.jugado !== false)
      .map(p => ({ id: p.id, fecha: p.fecha }))

    const estadoPorPartido = new Map(
      ((insRes.data ?? []) as { partido_id: string; estado: string }[]).map(i => [i.partido_id, i.estado])
    )

    const perfilTyped = perfil as { created_at: string; ausente_desde: string | null; ausente_hasta: string | null }
    const asistencia = resumenAsistencia({
      partidos: jugables,
      estadoPorPartido,
      ausenteEnFecha: fecha => ausenteEn(perfilTyped, fecha),
      desdeFecha: perfilTyped.created_at.slice(0, 10),
    })

    return NextResponse.json({
      ok: true,
      perfil,
      asistencia,
      // Cuántas faltas seguidas hacen falta para que empiece a restar: sin eso,
      // "2 faltas seguidas" no le dice nada al admin.
      faltas_gap: await getFaltasGap(admin, clubId),
      badges: ((badgesRes.data ?? []) as unknown as BadgeRow[]).map(b => ({
        badge_id: b.badge_id,
        badge_emoji: b.badge_emoji,
        badge_nombre: b.badge_nombre,
        votos: b.votos,
        fecha: b.partidos?.fecha ?? (b.earned_at ? b.earned_at.slice(0, 10) : null),
      })),
    })
  }

  // Cuántos entregaron su evaluación en cada partido reciente.
  // Va por el servidor porque el cliente ya no puede leer votos_reconocimiento
  // ni player_thumbs: esas tablas quedaron sin políticas para que los votos sean
  // anónimos de verdad (20260917_votos_sin_politicas / _thumbs_).
  // Los jugadores con foto de perfil, para la recompresión de avatares.
  // Solo superadmin: la lista en sí es inocua, pero la operación que viene
  // después reescribe el archivo de otra persona.
  if (accion === 'avatares') {
    if (yo.role !== 'superadmin') return NextResponse.json({ error: 'Solo superadmin' }, { status: 403 })
    const { data } = await admin
      .from('profiles')
      .select('id, username, avatar_url')
      .eq('club_id', clubId)
      .not('avatar_url', 'is', null)
      .order('username')
    return NextResponse.json({ ok: true, jugadores: data ?? [] })
  }

  if (accion === 'progreso_votaciones') {
    const desde = fechaColombia(new Date(Date.now() - 120 * 86400000))
    const { data: partidos } = await admin
      .from('partidos').select('id').eq('club_id', clubId).gte('fecha', desde)
    const ids = ((partidos ?? []) as { id: string }[]).map(p => p.id)
    if (ids.length === 0) return NextResponse.json({ ok: true, progreso: {} })

    // OJO: estas tablas pasan las 1000 filas que PostgREST devuelve por defecto.
    // Sin paginar, la primera versión de esto mostraba "2 de 14 votaron" en un
    // partido donde habían votado 8 — inscripciones cabía bajo el tope y salía
    // bien, pero votos_reconocimiento y player_thumbs venían cortadas.
    const [votos, thumbs, ins] = await Promise.all([
      leerTodo<{ partido_id: string; votante_id: string }>(
        (desde_, hasta_) => admin.from('votos_reconocimiento')
          .select('partido_id, votante_id').in('partido_id', ids).order('id').range(desde_, hasta_)
      ),
      leerTodo<{ partido_id: string; votante_id: string }>(
        (desde_, hasta_) => admin.from('player_thumbs')
          .select('partido_id, votante_id').in('partido_id', ids).order('id').range(desde_, hasta_)
      ),
      leerTodo<{ partido_id: string }>(
        (desde_, hasta_) => admin.from('inscripciones')
          .select('partido_id').eq('estado', 'confirmado').in('partido_id', ids).order('id').range(desde_, hasta_)
      ),
    ])
    const votosRes = { data: votos }, thumbsRes = { data: thumbs }, insRes = { data: ins }

    // Un jugador cuenta una sola vez aunque haya mandado votos y pulgares.
    const votantes = new Map<string, Set<string>>()
    for (const r of [...(votosRes.data ?? []), ...(thumbsRes.data ?? [])] as { partido_id: string; votante_id: string }[]) {
      let s = votantes.get(r.partido_id)
      if (!s) { s = new Set(); votantes.set(r.partido_id, s) }
      s.add(r.votante_id)
    }
    const confirmados = new Map<string, number>()
    for (const i of (insRes.data ?? []) as { partido_id: string }[]) {
      confirmados.set(i.partido_id, (confirmados.get(i.partido_id) ?? 0) + 1)
    }

    const progreso: Record<string, { votaron: number; total: number }> = {}
    for (const id of ids) {
      progreso[id] = { votaron: votantes.get(id)?.size ?? 0, total: confirmados.get(id) ?? 0 }
    }
    return NextResponse.json({ ok: true, progreso })
  }

  // ── Fondo MBA ────────────────────────────────────────────────────────────
  // El saldo real, el estado de cada partido jugado, los movimientos y el
  // reparto por jugador.
  //
  // El saldo sale de `fondo_movimientos` y es una suma firmada. Lo caro es el
  // reparto, que necesita saber quién estuvo en cada partido de la historia.
  //
  // Paginado: son las inscripciones confirmadas de TODOS los partidos, que
  // pasan de 1000 filas en cuanto el club lleva unos meses, y PostgREST corta
  // ahí sin avisar.
  if (accion === 'fondo') {
    if (!(await moduloActivoClub(admin, clubId, 'usar_fondo'))) return moduloApagado()
    const hoy = fechaColombia()
    type Perfil = { username: string; avatar_url: string | null }
    type FilaIns = {
      partido_id: string; player_id: string
      partidos: { fecha: string; jugado: boolean | null } | { fecha: string; jugado: boolean | null }[] | null
      profiles: Perfil | Perfil[] | null
    }
    type FilaInv = { partido_id: string; partidos: FilaIns['partidos'] }
    type FilaMov = {
      id: string; fecha: string; tipo: TipoMovimiento; monto: number
      partido_id: string | null; encargado_id: string | null; concepto: string | null
      profiles: Perfil | Perfil[] | null
    }
    type FilaPartido = { id: string; fecha: string; dia_semana: string; jugado: boolean | null }

    const [movsRes, partidosRes, settingsRes, ins, invs] = await Promise.all([
      admin.from('fondo_movimientos')
        .select('id, fecha, tipo, monto, partido_id, encargado_id, concepto, profiles!encargado_id(username, avatar_url)')
        .eq('club_id', clubId)
        .order('fecha', { ascending: false }).order('id'),
      admin.from('partidos')
        .select('id, fecha, dia_semana, jugado')
        .eq('club_id', clubId).lte('fecha', hoy)
        .order('fecha', { ascending: false }),
      admin.from('app_settings').select('key, value').eq('club_id', clubId),
      leerTodo<FilaIns>((d, h) => admin.from('inscripciones')
        .select('partido_id, player_id, partidos!inner(fecha, jugado), profiles!player_id(username, avatar_url)')
        .eq('club_id', clubId).eq('estado', 'confirmado')
        .lte('partidos.fecha', hoy)
        .order('id').range(d, h)),
      leerTodo<FilaInv>((d, h) => admin.from('invitados')
        .select('partido_id, partidos!inner(fecha, jugado)')
        .eq('club_id', clubId).eq('estado', 'confirmado')
        .lte('partidos.fecha', hoy)
        .order('id').range(d, h)),
    ])

    // Acá sí se devuelve el error en vez de un payload vacío. Sin la migración
    // corrida esta consulta falla, y un fondo en $0 con cara de dato correcto es
    // peor que una pantalla que dice que algo se rompió.
    if (movsRes.error) return NextResponse.json({ error: safeError(movsRes.error) }, { status: 500 })

    const uno = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? x[0] ?? null : x)
    // Cuenta un partido que se jugó: los que un admin marcó como no jugado se
    // cancelaron y nadie pagó cancha. `jugado` NULL es de antes de que existiera
    // la marca y cuenta como jugado, igual que en el rating. El de HOY solo
    // cuenta si ya se marcó jugado: a las 3 PM todavía no ha pasado nada.
    const seJugo = (p: { fecha: string; jugado: boolean | null } | null) =>
      !!p && p.jugado !== false && (p.fecha < hoy || p.jugado === true)

    const settings: Record<string, unknown> = {}
    for (const row of (settingsRes.data ?? [])) {
      settings[(row as { key: string; value: unknown }).key] = (row as { key: string; value: unknown }).value
    }

    const movimientos: Movimiento[] = ((movsRes.data ?? []) as unknown as FilaMov[]).map(m => ({
      id: m.id, fecha: m.fecha, tipo: m.tipo, monto: m.monto,
      partido_id: m.partido_id, encargado_id: m.encargado_id,
      encargado: uno(m.profiles), concepto: m.concepto,
    }))

    const movPorPartido = new Map<string, Movimiento>()
    for (const m of movimientos) if (m.partido_id) movPorPartido.set(m.partido_id, m)

    // Un renglón por partido jugado, con su movimiento si ya lo registraron. Los
    // que quedan sin movimiento son los que hay que ir a preguntar: la lista de
    // WhatsApp no podía señalarlos, y es la mitad de para qué existe la pantalla.
    const por_partido = ((partidosRes.data ?? []) as FilaPartido[])
      .filter(p => seJugo(p))
      .map(p => ({
        partido_id: p.id, fecha: p.fecha, dia_semana: p.dia_semana,
        mov: movPorPartido.get(p.id) ?? null,
      }))
    const sin_registrar = por_partido.filter(p => !p.mov).length

    // Un aporte sin partido (los de mayo de 2026, anteriores al primer partido
    // de la base) entra al saldo igual, pero no hay a quién repartírselo. Se le
    // da su propio id como clave para que caiga en `sinRepartir` y se vea.
    const aportes: AporteMatch[] = movimientos
      .filter(m => m.tipo === 'aporte')
      .map(m => ({ partido_id: m.partido_id ?? m.id, fecha: m.fecha, monto: m.monto }))

    const participaciones: Participacion[] = []
    for (const r of ins) {
      const p = uno(r.partidos), pr = uno(r.profiles)
      if (!seJugo(p) || !pr) continue
      participaciones.push({
        partido_id: r.partido_id, player_id: r.player_id,
        username: pr.username, avatar_url: pr.avatar_url,
      })
    }
    const invitados: { partido_id: string }[] = []
    for (const r of invs) {
      if (seJugo(uno(r.partidos))) invitados.push({ partido_id: r.partido_id })
    }

    return NextResponse.json({
      ok: true,
      aporte_default: aporteDeSettings(settings),
      ...calcularSaldo(movimientos),
      movimientos,
      por_partido,
      sin_registrar,
      reparto: calcularRanking(aportes, participaciones, invitados),
    })
  }

  if (accion === 'settings') {
    const { data } = await admin.from('app_settings').select('key, value, updated_at').eq('club_id', clubId)
    const settings: Record<string, unknown> = {}
    for (const row of (data ?? [])) {
      settings[(row as { key: string; value: unknown }).key] = (row as { key: string; value: unknown }).value
    }
    // El nombre y la ciudad viven en `clubs`, no en app_settings.
    const { data: club } = await admin.from('clubs').select('nombre, ciudad').eq('id', clubId).single()
    settings.club_nombre = (club as { nombre?: string } | null)?.nombre ?? ''
    settings.club_ciudad = (club as { ciudad?: string | null } | null)?.ciudad ?? ''
    // Badges/tiers are structured config — return them parsed (with defaults).
    return NextResponse.json({
      ok: true,
      settings,
      badges: parseBadges(settings[BADGES_SETTING_KEY]),
      tiers: parseTiers(settings[TIERS_SETTING_KEY]),
      quorum: quorumDeSettings(settings),
      tema: parseTema(settings[TEMA_KEY]) ?? TEMA_DEFAULT,
    })
  }

  return NextResponse.json({ error: 'Acción no reconocida' }, { status: 400 })
}

// ── POST /api/admin — acciones de admin ───────────────────────────────────────
export async function POST(req: NextRequest) {
  const m = await miembroActual(req, { rol: 'admin' })
  if (!m.ok) return m.res
  const { yo } = m
  const clubId = yo.club_id
  const admin = createAdminClient()
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo de la solicitud inválido' }, { status: 400 })
  }
  const { accion } = body
  const ip = getIP(req)

  // Superadmin-only actions
  if (SUPERADMIN_ONLY.has(accion as string) && yo.role !== 'superadmin') {
    return NextResponse.json({ error: 'Acción reservada para superadmin' }, { status: 403 })
  }

  const modulo = MODULO_DE_ACCION[accion as string]
  if (modulo && !(await moduloActivoClub(admin, clubId, modulo))) return moduloApagado()

  // ── Aprobar jugador pendiente ───────────────────────────────────────────────
  if (accion === 'aprobar_jugador') {
    const { player_id } = body
    if (!isUUID(player_id)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })

    const { data: info } = await admin.from('profiles').select('username').eq('club_id', clubId).eq('id', player_id as string).single()
    const { error } = await admin.from('profiles').update({ aprobado: true }).eq('club_id', clubId).eq('id', player_id as string)
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'aprobar_jugador', detalles: { player_id, username: (info as { username?: string })?.username }, ip })
    return NextResponse.json({ ok: true, mensaje: `Jugador ${(info as { username?: string })?.username ?? ''} aprobado.` })
  }

  // ── Rechazar jugador pendiente (elimina la cuenta) ─────────────────────────
  if (accion === 'rechazar_jugador') {
    const { player_id } = body
    if (!isUUID(player_id)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })

    const { data: info } = await admin.from('profiles').select('user_id, username, role').eq('club_id', clubId).eq('id', player_id as string).maybeSingle()
    // A miss means the id isn't in this admin's club.
    if (!info) return NextResponse.json({ error: 'Jugador no encontrado' }, { status: 404 })
    if (isPrivileged((info as { role?: string })?.role)) return ERR_PRIVILEGED()
    const error = await borrarPerfil(admin, clubId, player_id as string, (info as { user_id: string }).user_id)
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'rechazar_jugador', detalles: { player_id, username: (info as { username?: string })?.username }, ip })
    return NextResponse.json({ ok: true, mensaje: `Solicitud de ${(info as { username?: string })?.username ?? ''} rechazada.` })
  }

  // ── Eliminar jugador permanentemente ──────────────────────────────────────
  if (accion === 'eliminar_jugador') {
    const { player_id } = body
    if (!isUUID(player_id)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })

    const { data: info } = await admin.from('profiles').select('user_id, username, email, role').eq('club_id', clubId).eq('id', player_id as string).maybeSingle()
    const infoTyped = info as { user_id: string; username?: string; email?: string; role?: string } | null
    if (!infoTyped) return NextResponse.json({ error: 'Jugador no encontrado' }, { status: 404 })
    if (isPrivileged(infoTyped?.role)) return ERR_PRIVILEGED()

    // Remove from future matches
    const hoy = new Date().toISOString().split('T')[0]
    const { data: ins } = await admin
      .from('inscripciones')
      .select('id, partido_id, estado, partidos(fecha)')
      .eq('club_id', clubId)
      .eq('player_id', player_id as string)

    for (const i of (ins ?? [])) {
      const fecha = (i as unknown as { partidos: { fecha: string } }).partidos?.fecha ?? ''
      if (fecha >= hoy) {
        await admin.from('inscripciones').delete().eq('id', i.id)
        const { confirmadosLiberados } = await cancelarInvitadosDe(admin, i.partido_id, player_id as string)
        const liberados = (i.estado === 'confirmado' ? 1 : 0) + confirmadosLiberados
        for (let k = 0; k < liberados; k++) {
          await admin.rpc('promover_espera', { p_partido_id: i.partido_id })
        }
      }
    }

    const error = await borrarPerfil(admin, clubId, player_id as string, infoTyped.user_id)
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'eliminar_jugador', detalles: { player_id, username: infoTyped?.username, email: infoTyped?.email }, ip })
    return NextResponse.json({ ok: true, mensaje: `Jugador ${infoTyped?.username ?? ''} eliminado permanentemente.` })
  }

  // ── Banear usuario ─────────────────────────────────────────────────────────
  if (accion === 'banear') {
    const { player_id, razon, fecha_liberacion } = body

    if (!isUUID(player_id)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })
    const razonSafe = isString(razon, 0, 300) ? (razon as string).trim() : 'Multa pendiente'
    const fechaSafe = isDate(fecha_liberacion) ? (fecha_liberacion as string) : null

    const { data: info } = await admin.from('profiles').select('username, role').eq('club_id', clubId).eq('id', player_id as string).single()
    if (!info) return NextResponse.json({ error: 'Jugador no encontrado' }, { status: 404 })
    if (isPrivileged((info as { role?: string })?.role)) return ERR_PRIVILEGED()
    const { error } = await admin
      .from('profiles')
      .update({
        baneado: true,
        fecha_ban: new Date().toISOString(),
        fecha_liberacion: fechaSafe,
        razon_ban: razonSafe,
      })
      .eq('club_id', clubId)
      .eq('id', player_id)

    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    const hoy = new Date().toISOString().split('T')[0]
    const { data: inscripciones } = await admin
      .from('inscripciones')
      .select('id, partido_id, estado, partidos(fecha)')
      .eq('club_id', clubId)
      .eq('player_id', player_id)

    for (const ins of (inscripciones ?? [])) {
      const fecha = (ins as unknown as { partidos: { fecha: string } }).partidos?.fecha ?? ''
      if (fecha >= hoy) {
        await admin.from('inscripciones').delete().eq('id', ins.id)
        const { confirmadosLiberados } = await cancelarInvitadosDe(admin, ins.partido_id, player_id as string)
        const liberados = (ins.estado === 'confirmado' ? 1 : 0) + confirmadosLiberados
        for (let k = 0; k < liberados; k++) {
          await admin.rpc('promover_espera', { p_partido_id: ins.partido_id })
        }
        if (liberados > 0) await internalFetch('/api/notify', { method: 'POST' }).catch(() => {})
      }
    }

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'banear', detalles: { player_id, username: (info as { username?: string })?.username, razon: razonSafe, fecha_liberacion: fechaSafe }, ip })
    return NextResponse.json({ ok: true, mensaje: 'Usuario suspendido y removido de partidos futuros.' })
  }

  // ── Liberar ban ────────────────────────────────────────────────────────────
  if (accion === 'liberar') {
    const { player_id } = body
    if (!isUUID(player_id)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })

    const { data: info } = await admin.from('profiles').select('username').eq('club_id', clubId).eq('id', player_id as string).single()
    const { error } = await admin
      .from('profiles')
      .update({ baneado: false, fecha_ban: null, fecha_liberacion: null, razon_ban: null })
      .eq('club_id', clubId).eq('id', player_id)

    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'liberar_ban', detalles: { player_id, username: (info as { username?: string })?.username }, ip })
    return NextResponse.json({ ok: true })
  }

  // ── Remover de un partido ──────────────────────────────────────────────────
  if (accion === 'remover_partido') {
    const { player_id, partido_id } = body
    if (!isUUID(player_id) || !isUUID(partido_id)) {
      return NextResponse.json({ error: 'IDs inválidos' }, { status: 400 })
    }

    const { data: ins } = await admin
      .from('inscripciones')
      .select('id, estado, profiles!player_id(username), partidos(fecha)')
      .eq('club_id', clubId)
      .eq('player_id', player_id)
      .eq('partido_id', partido_id)
      .maybeSingle()

    if (!ins) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

    await admin.from('inscripciones').delete().eq('id', ins.id)

    // Sus invitados salen con él, igual que cuando se baja solo.
    const invCancelados = await cancelarInvitadosDe(admin, partido_id as string, player_id as string)
    const cuposLiberados = (ins.estado === 'confirmado' ? 1 : 0) + invCancelados.confirmadosLiberados

    if (cuposLiberados > 0) {
      for (let i = 0; i < cuposLiberados; i++) {
        const { error: promErr } = await admin.rpc('promover_espera', { p_partido_id: partido_id })
        if (promErr) { console.error('[admin] promover_espera failed:', promErr.message); break }
      }
      await internalFetch('/api/notify', { method: 'POST' })
      await sincronizarAlineacion(admin, partido_id as string, clubId)
    }

    const username = (ins as unknown as { profiles: { username: string } }).profiles?.username
    const fecha = (ins as unknown as { partidos: { fecha: string } }).partidos?.fecha
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'remover_partido', detalles: { player_id, partido_id, username, fecha, invitados_cancelados: invCancelados.nombres }, ip })
    return NextResponse.json({
      ok: true,
      ...(invCancelados.nombres.length ? { mensaje: `También se cancelaron sus invitados: ${invCancelados.nombres.join(', ')}.` } : {}),
    })
  }

  // ── Mover a espera ─────────────────────────────────────────────────────────
  if (accion === 'mover_espera') {
    const { player_id, partido_id } = body
    if (!isUUID(player_id) || !isUUID(partido_id)) {
      return NextResponse.json({ error: 'IDs inválidos' }, { status: 400 })
    }

    const { data: ins } = await admin
      .from('inscripciones')
      .select('id, estado, profiles!player_id(username)')
      .eq('club_id', clubId)
      .eq('player_id', player_id)
      .eq('partido_id', partido_id)
      .maybeSingle()

    if (!ins) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
    if (ins.estado !== 'confirmado') {
      return NextResponse.json({ error: 'Solo se pueden mover jugadores confirmados' }, { status: 400 })
    }

    // Get next espera position
    const { data: posicion } = await admin.rpc('siguiente_posicion_espera', { p_partido_id: partido_id })

    await admin.from('inscripciones')
      .update({ estado: 'espera', posicion_espera: posicion })
      .eq('id', ins.id)

    await sincronizarAlineacion(admin, partido_id as string, clubId)

    const username = (ins as unknown as { profiles: { username: string } }).profiles?.username
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'mover_espera', detalles: { player_id, partido_id, username }, ip })
    return NextResponse.json({ ok: true, mensaje: `${username} movido a lista de espera.` })
  }

  // ── Promover jugador específico de espera (con swap opcional) ───────────────
  if (accion === 'promover_espera_manual') {
    const { inscripcion_id, partido_id, swap_player_id } = body
    if (!isUUID(inscripcion_id) || !isUUID(partido_id)) {
      return NextResponse.json({ error: 'IDs inválidos' }, { status: 400 })
    }

    const { data: ins } = await admin
      .from('inscripciones')
      .select('id, estado, player_id, profiles!player_id(username)')
      .eq('club_id', clubId)
      .eq('partido_id', partido_id as string)
      .eq('id', inscripcion_id as string)
      .maybeSingle()

    if (!ins) return NextResponse.json({ error: 'Inscripción no encontrada' }, { status: 404 })
    if ((ins as { estado: string }).estado !== 'espera') {
      return NextResponse.json({ error: 'El jugador no está en espera' }, { status: 400 })
    }

    const { count: confirmados } = await admin
      .from('inscripciones')
      .select('id', { count: 'exact', head: true })
      .eq('partido_id', partido_id as string)
      .eq('estado', 'confirmado')

    const { data: partidoData } = await admin.from('partidos').select('cupos_total').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle()
    const cupos = (partidoData as { cupos_total: number } | null)?.cupos_total ?? 14
    const lleno = (confirmados ?? 0) >= cupos

    if (lleno) {
      if (!isUUID(swap_player_id)) {
        return NextResponse.json({ error: 'Partido lleno. Debes elegir quién cede su cupo.' }, { status: 400 })
      }
      // Move swap player to end of espera queue
      const { data: swapIns } = await admin
        .from('inscripciones')
        .select('id, profiles!player_id(username)')
        .eq('partido_id', partido_id as string)
        .eq('player_id', swap_player_id as string)
        .eq('estado', 'confirmado')
        .single()

      if (!swapIns) return NextResponse.json({ error: 'Jugador a ceder no encontrado o no confirmado' }, { status: 404 })

      const { data: swapPos } = await admin.rpc('siguiente_posicion_espera', { p_partido_id: partido_id })
      await admin.from('inscripciones')
        .update({ estado: 'espera', posicion_espera: swapPos })
        .eq('id', swapIns.id)

      const swapUsername = ((swapIns as unknown as { profiles: { username: string } }).profiles)?.username
      await logActivity({
        club_id: clubId, user_id: yo.id,
        username: yo.username,
        accion: 'mover_espera',
        detalles: { player_id: swap_player_id, partido_id, username: swapUsername, forzado_por_promocion: true },
        ip,
      })
    }

    // Promote the espera player
    await admin.from('inscripciones')
      .update({ estado: 'confirmado', posicion_espera: null })
      .eq('id', inscripcion_id as string)

    // Queue promotion notification (email + push)
    const [{ data: promotedProfile }, { data: promotedPartido }] = await Promise.all([
      admin.from('profiles').select('email, username').eq('id', (ins as { player_id: string }).player_id).single(),
      admin.from('partidos').select('fecha').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle(),
    ])
    if (promotedProfile && promotedPartido) {
      await admin.from('notificaciones_pendientes').insert({
        club_id: clubId,
        player_id: (ins as { player_id: string }).player_id,
        email: (promotedProfile as { email: string }).email,
        username: (promotedProfile as { username: string }).username,
        partido_id,
        fecha_partido: (promotedPartido as { fecha: string }).fecha,
        tipo: 'promovido',
      })
      await internalFetch('/api/notify', { method: 'POST' })
    }

    // Renumber remaining espera queue
    const { data: espera } = await admin
      .from('inscripciones')
      .select('id')
      .eq('partido_id', partido_id as string)
      .eq('estado', 'espera')
      .order('posicion_espera', { ascending: true, nullsFirst: false })
    for (let i = 0; i < (espera ?? []).length; i++) {
      await admin.from('inscripciones').update({ posicion_espera: i + 1 }).eq('id', espera![i].id)
    }

    // Con swap, el que cedió el cupo sale y el promovido ocupa su lugar en el
    // equipo. Sin swap (había cupo), el promovido va al equipo más corto.
    await sincronizarAlineacion(admin, partido_id as string, clubId)

    const promoted = ((ins as unknown as { profiles: { username: string } }).profiles)?.username
    await logActivity({
      club_id: clubId, user_id: yo.id,
      username: yo.username,
      accion: 'promover_espera_manual',
      detalles: { inscripcion_id, partido_id, username: promoted, swap_player_id: swap_player_id ?? null },
      ip,
    })
    return NextResponse.json({ ok: true, mensaje: `${promoted} promovido a confirmado.` })
  }

  // ── Admin agrega jugador manualmente ────────────────────────────────────────
  if (accion === 'agregar_jugador_partido') {
    const { player_id, partido_id, estado: estadoRaw } = body
    if (!isUUID(player_id) || !isUUID(partido_id)) {
      return NextResponse.json({ error: 'IDs inválidos' }, { status: 400 })
    }
    const { data: pOwn } = await admin
      .from('partidos').select('id').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle()
    if (!pOwn) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })
    const estado = estadoRaw === 'espera' ? 'espera' : 'confirmado'

    // Not already inscribed
    const { data: existing } = await admin.from('inscripciones').select('id')
      .eq('partido_id', partido_id as string).eq('player_id', player_id as string).maybeSingle()
    if (existing) return NextResponse.json({ error: 'El jugador ya está inscrito en este partido' }, { status: 409 })

    const { data: targetProfile } = await admin.from('profiles').select('username, aprobado').eq('club_id', clubId).eq('id', player_id as string).single()
    if (!targetProfile?.aprobado) return NextResponse.json({ error: 'El jugador no está aprobado' }, { status: 400 })

    let posicion_espera: number | null = null
    if (estado === 'espera') {
      const { data: pos } = await admin.rpc('siguiente_posicion_espera', { p_partido_id: partido_id })
      posicion_espera = pos
    } else {
      // Check cupos if confirming
      const { count: confirmados } = await admin.from('inscripciones').select('id', { count: 'exact', head: true })
        .eq('partido_id', partido_id as string).eq('estado', 'confirmado')
      const { data: partidoData } = await admin.from('partidos').select('cupos_total').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle()
      const cupos = (partidoData as { cupos_total: number } | null)?.cupos_total ?? 14
      if ((confirmados ?? 0) >= cupos) {
        return NextResponse.json({ error: 'No hay cupos disponibles. Agrégalo a espera o libera un cupo primero.' }, { status: 400 })
      }
    }

    const { error } = await admin.from('inscripciones').insert({
      club_id: clubId,
      partido_id,
      player_id,
      estado,
      posicion_espera,
      added_by: yo.id,
    })
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    const targetUsername = (targetProfile as { username: string }).username
    await logActivity({
      club_id: clubId, user_id: yo.id,
      username: yo.username,
      accion: 'agregar_jugador_partido',
      detalles: { player_id, partido_id, username: targetUsername, estado },
      ip,
    })
    return NextResponse.json({ ok: true, mensaje: `${targetUsername} agregado como ${estado}.` })
  }

  // ── Corregir el equipo de un jugador en un partido ya jugado ───────────────
  // Pasa (dos que se cambiaron de equipo en la cancha) y antes solo se podía
  // con SQL. Recalcula el puntaje del partido al final: el resultado de cada
  // uno depende del equipo en que quedó.
  if (accion === 'cambiar_equipo_jugador') {
    const { player_id, partido_id, equipo_id } = body
    if (!isUUID(player_id) || !isUUID(partido_id) || (equipo_id !== null && !isUUID(equipo_id))) {
      return NextResponse.json({ error: 'IDs inválidos' }, { status: 400 })
    }
    const { data: pOwn } = await admin.from('partidos').select('id').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle()
    if (!pOwn) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })

    const { data: eqs } = await admin.from('equipos').select('id, color').eq('partido_id', partido_id as string)
    const equipos = (eqs ?? []) as { id: string; color: string | null }[]
    if (equipo_id !== null && !equipos.some(e => e.id === equipo_id)) {
      return NextResponse.json({ error: 'Ese equipo no es de este partido' }, { status: 400 })
    }
    const { data: ins } = await admin.from('inscripciones').select('id, estado, profiles!player_id(username)')
      .eq('partido_id', partido_id as string).eq('player_id', player_id as string).maybeSingle()
    if (!ins) return NextResponse.json({ error: 'El jugador no está inscrito en este partido' }, { status: 400 })
    const username = (ins as unknown as { profiles: { username: string } | null }).profiles?.username ?? ''

    if (equipos.length) {
      const { error: delErr } = await admin.from('equipo_jugadores').delete()
        .eq('player_id', player_id as string).in('equipo_id', equipos.map(e => e.id))
      if (delErr) return NextResponse.json({ error: safeError(delErr) }, { status: 500 })
    }
    if (equipo_id !== null) {
      const { error: insErr } = await admin.from('equipo_jugadores')
        .insert({ club_id: clubId, equipo_id, player_id })
      if (insErr) return NextResponse.json({ error: safeError(insErr) }, { status: 500 })
    }

    let recalculo = ''
    try {
      await revertMatchRatings(admin, partido_id as string)
      const r = await applyMatchRatings(admin, partido_id as string)
      recalculo = r.applied ? ' Puntaje del partido recalculado.' : ''
    } catch (e) { console.error('[rating] cambiar_equipo_jugador:', e) }

    const color = equipos.find(e => e.id === equipo_id)?.color ?? null
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'cambiar_equipo_jugador', detalles: { partido_id, player_id, username, equipo: color }, ip })
    return NextResponse.json({ ok: true, mensaje: `${username} → ${color ?? 'sin equipo'}.${recalculo}` })
  }

  // ── Recalcular el puntaje de un partido ────────────────────────────────────
  // Deshace lo que movió el partido y lo vuelve a calcular con los datos de
  // hoy (inscritos, equipos, resultado, votos). Lo mismo que hace guardar el
  // marcador, sin tener que volver a escribirlo.
  if (accion === 'recalcular_partido') {
    const { partido_id } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })
    const { data: pOwn } = await admin.from('partidos').select('id').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle()
    if (!pOwn) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })

    const RAZON: Record<string, string> = {
      evaluaciones_abiertas: 'las votaciones siguen abiertas; se calcula al cerrarlas',
      no_jugado: 'el partido está marcado como no jugado',
      sin_resultado: 'el partido no tiene marcador',
      sin_jugadores: 'no hay jugadores para calificar',
      ya_aplicado: 'no se pudo borrar el cálculo anterior, intenta de nuevo',
      error_guardando: 'no se pudo guardar el cálculo, intenta de nuevo',
    }
    try {
      const { reverted } = await revertMatchRatings(admin, partido_id as string)
      const r = await applyMatchRatings(admin, partido_id as string)
      await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'recalcular_partido', detalles: { partido_id, revertidos: reverted, aplicados: r.applied, saltado: r.skipped ?? null }, ip })
      if (!r.applied) {
        return NextResponse.json({ ok: true, mensaje: `No se calculó: ${RAZON[r.skipped ?? ''] ?? r.skipped ?? 'sin datos'}.` })
      }
      return NextResponse.json({ ok: true, mensaje: `Puntaje recalculado para ${r.applied} jugadores.` })
    } catch (e) {
      return NextResponse.json({ error: safeError(e as Error) }, { status: 500 })
    }
  }

  // ── Crear partido ──────────────────────────────────────────────────────────
  if (accion === 'crear_partido') {
    const { fecha, hora, cupos_total, hora_apertura, dias_antes_apertura, tipo, notif_apertura_at, notif_recordatorio_at, lugar, repetir_semanal } = body

    if (!isDate(fecha)) return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 })
    if (!isIntInRange(cupos_total, 2, 30)) return NextResponse.json({ error: 'Cupos debe ser entre 2 y 30' }, { status: 400 })
    if (!isIntInRange(dias_antes_apertura, 0, 14)) return NextResponse.json({ error: 'Días antes debe ser entre 0 y 14' }, { status: 400 })

    // Repetir cada semana. Ya NO crea N partidos de una: guarda una plantilla
    // y el cron va creando de a uno, manteniendo unos pocos por delante (ver
    // lib/recurrencia). Crear ocho de golpe funcionaba, pero dejaba el
    // calendario con ocho tarjetas de partidos a mes y medio vista.
    const repetirSemanal = repetir_semanal === true || repetir_semanal === 'true'

    const tipoPartido = tipo === 'minitorneo' ? 'minitorneo' : 'normal'
    if (tipoPartido === 'minitorneo' && !(await moduloActivoClub(admin, clubId, 'usar_minitorneo'))) return moduloApagado()
    const dia_semana = DIAS_SEMANA[diaDeFecha(fecha as string)]
    const horaFinal = isString(hora, 4, 8) ? (hora as string) : '19:00:00'
    const aperturaFinal = isString(hora_apertura, 4, 8) ? (hora_apertura as string) : '10:00:00'
    const lugarFinal = isString(lugar, 1, 120) ? (lugar as string).trim() : ''

    const { error } = await admin
      .from('partidos')
      .insert({
        club_id: clubId,
        fecha: fecha as string,
        dia_semana,
        hora: horaFinal,
        cupos_total: parseInt(String(cupos_total), 10),
        hora_apertura: aperturaFinal,
        dias_antes_apertura: parseInt(String(dias_antes_apertura), 10),
        inscripcion_abierta: false,
        tipo: tipoPartido,
        ...(lugarFinal ? { lugar: lugarFinal } : {}),
        ...(notif_apertura_at ? { notif_apertura_at } : {}),
        ...(notif_recordatorio_at ? { notif_recordatorio_at } : {}),
      })

    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    let extra = ''
    if (repetirSemanal) {
      const { data: filaRec } = await admin
        .from('app_settings').select('value').eq('club_id', clubId).eq('key', RECURRENCIA_KEY).maybeSingle()
      const plantillas = parsePlantillas((filaRec as { value?: unknown } | null)?.value)

      if (plantillas.some(pl => pl.dia === diaDeFecha(fecha as string))) {
        extra = ` ${nombreDia(diaDeFecha(fecha as string))} ya se repetían solos.`
      } else if (plantillas.length >= MAX_PLANTILLAS) {
        extra = ` No se pudo guardar la repetición: ya hay ${MAX_PLANTILLAS} activas.`
      } else {
        const plantilla = {
          id: randomUUID(),
          dia: diaDeFecha(fecha as string),
          hora: horaFinal,
          hora_apertura: aperturaFinal,
          dias_antes: parseInt(String(dias_antes_apertura), 10),
          cupos: parseInt(String(cupos_total), 10),
          tipo: tipoPartido,
          lugar: lugarFinal,
          desde: fecha as string,
          creado_hasta: fecha as string,
        }
        const { error: errRec } = await admin.from('app_settings').upsert({
          club_id: clubId,
          key: RECURRENCIA_KEY,
          value: [...plantillas, plantilla],
          updated_at: new Date().toISOString(),
          updated_by: yo.id,
        }, { onConflict: 'club_id,key' })
        extra = errRec
          ? ' (el partido quedó creado, pero no se pudo guardar la repetición)'
          : ` A partir de ahora ${nombreDia(plantilla.dia)} se crean solos.`
        if (errRec) console.error('[crear_partido] recurrencia', errRec)
      }
    }

    await logActivity({
      club_id: clubId, user_id: yo.id, username: yo.username, accion: 'crear_partido',
      detalles: { fecha, dia_semana, hora: horaFinal, cupos_total, tipo: tipoPartido, repetir_semanal: repetirSemanal },
      ip,
    })

    const etiqueta = tipoPartido === 'minitorneo' ? '🟣 Minitorneo' : 'Partido'
    return NextResponse.json({ ok: true, mensaje: `${etiqueta} del ${dia_semana} ${fecha} creado.${extra}` })
  }

  // ── Dejar de repetir ───────────────────────────────────────────────────────
  // Borra la plantilla de ese día. Los partidos ya creados NO se tocan: están
  // en el calendario, puede haber gente inscrita, y "dejar de repetir" quiere
  // decir "no crees más", no "borra los que hay".
  if (accion === 'detener_recurrencia') {
    const { dia } = body
    const d = Number(dia)
    if (!Number.isInteger(d) || d < 0 || d > 6) {
      return NextResponse.json({ error: 'Día inválido' }, { status: 400 })
    }

    const { data: filaRec } = await admin
      .from('app_settings').select('value').eq('club_id', clubId).eq('key', RECURRENCIA_KEY).maybeSingle()
    const plantillas = parsePlantillas((filaRec as { value?: unknown } | null)?.value)
    const quedan = plantillas.filter(pl => pl.dia !== d)

    if (quedan.length === plantillas.length) {
      return NextResponse.json({ error: `${nombreDia(d)} no se estaban repitiendo.` }, { status: 400 })
    }

    const { error } = await admin.from('app_settings').upsert({
      club_id: clubId,
      key: RECURRENCIA_KEY,
      value: quedan,
      updated_at: new Date().toISOString(),
      updated_by: yo.id,
    }, { onConflict: 'club_id,key' })
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'detener_recurrencia', detalles: { dia: d }, ip })
    return NextResponse.json({ ok: true, mensaje: `${nombreDia(d)} ya no se crean solos. Los que están en el calendario se quedan.` })
  }

  // ── Actualizar tiempos de notificación de un partido ───────────────────────
  if (accion === 'actualizar_notif') {
    const { partido_id, notif_apertura_at, notif_recordatorio_at } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })

    const { error } = await admin.from('partidos').update({
      ...(notif_apertura_at !== undefined ? { notif_apertura_at: notif_apertura_at || null } : {}),
      ...(notif_recordatorio_at !== undefined ? { notif_recordatorio_at: notif_recordatorio_at || null } : {}),
      notif_apertura_sent: false,
      notif_recordatorio_sent: false,
    }).eq('id', partido_id as string).eq('club_id', clubId)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'actualizar_notif_partido', detalles: { partido_id, notif_apertura_at, notif_recordatorio_at } })
    return NextResponse.json({ ok: true })
  }

  // ── Editar partido ─────────────────────────────────────────────────────────
  if (accion === 'editar_partido') {
    const { partido_id, fecha, hora, cupos_total, hora_apertura, dias_antes_apertura, lugar } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })
    if (!isDate(fecha)) return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 })
    if (!isIntInRange(cupos_total, 2, 30)) return NextResponse.json({ error: 'Cupos debe ser entre 2 y 30' }, { status: 400 })
    if (!isIntInRange(dias_antes_apertura, 0, 14)) return NextResponse.json({ error: 'Días antes debe ser entre 0 y 14' }, { status: 400 })

    const date = new Date((fecha as string) + 'T12:00:00')
    const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
    const dia_semana = dias[date.getDay()]

    const { error } = await admin.from('partidos').update({
      fecha: fecha as string,
      dia_semana,
      hora: isString(hora, 4, 8) ? (hora as string) : '19:00:00',
      cupos_total: parseInt(String(cupos_total), 10),
      hora_apertura: isString(hora_apertura, 4, 8) ? (hora_apertura as string) : '10:00:00',
      dias_antes_apertura: parseInt(String(dias_antes_apertura), 10),
      lugar: isString(lugar, 1, 120) ? (lugar as string).trim() : null,
    }).eq('id', partido_id as string).eq('club_id', clubId)

    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'editar_partido', detalles: { partido_id, fecha, dia_semana, hora, cupos_total }, ip })
    return NextResponse.json({ ok: true, mensaje: `Partido del ${dia_semana} ${fecha} actualizado.` })
  }

  // ── Eliminar partido ───────────────────────────────────────────────────────
  if (accion === 'eliminar_partido') {
    const { partido_id } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })

    const { data: p } = await admin.from('partidos').select('fecha, dia_semana').eq('id', partido_id as string).eq('club_id', clubId).single()
    const { error } = await admin.from('partidos').delete().eq('id', partido_id as string).eq('club_id', clubId)
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'eliminar_partido', detalles: { partido_id, fecha: (p as { fecha?: string })?.fecha, dia_semana: (p as { dia_semana?: string })?.dia_semana }, ip })
    return NextResponse.json({ ok: true, mensaje: 'Partido eliminado.' })
  }

  // ── Enviar enlace para cambiar contraseña ─────────────────────────────────
  // La contraseña es de la persona y sirve en todos sus clubes, así que un club
  // no la fija: le manda el enlace a su correo de Auth (nunca `profiles.email`,
  // que es solo una copia). El enlace no se devuelve ni se registra.
  if (accion === 'enviar_recuperacion') {
    const { player_id } = body
    if (!isUUID(player_id)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })

    const { data: target } = await admin.from('profiles').select('user_id, username, role').eq('club_id', clubId).eq('id', player_id as string).maybeSingle()
    if (!target) return NextResponse.json({ error: 'Jugador no encontrado' }, { status: 404 })
    const t = target as { user_id: string; username: string; role: string }
    if (isPrivileged(t.role)) return ERR_PRIVILEGED()
    if (isRateLimited(`recuperacion:${player_id}`, 3, 60 * 60 * 1000)) {
      return NextResponse.json({ error: 'Ya se enviaron varios enlaces. Intenta en una hora.' }, { status: 429 })
    }

    const { data: cuenta, error: cuentaErr } = await admin.auth.admin.getUserById(t.user_id)
    const correo = cuenta?.user?.email
    if (cuentaErr || !correo) return NextResponse.json({ error: 'No se encontró el correo de la cuenta' }, { status: 500 })
    const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: 'recovery', email: correo })
    const tokenHash = link?.properties?.hashed_token
    if (linkErr || !tokenHash) return NextResponse.json({ error: 'No se pudo generar el enlace' }, { status: 500 })

    const envio = await sendRecuperacionEmail({
      email: correo,
      username: t.username,
      enlace: `${APP_URL}/actualizar-password?token_hash=${encodeURIComponent(tokenHash)}&type=recovery`,
      clubNombre: getClubNombre(req),
    })
    if (!envio.ok) return NextResponse.json({ error: 'No se pudo enviar el correo' }, { status: 500 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'enviar_recuperacion', detalles: { player_id, username: t.username }, ip })
    return NextResponse.json({ ok: true, mensaje: `Enlace enviado al correo de ${t.username}.` })
  }

  // ── Toggle uniforme ────────────────────────────────────────────────────────
  if (accion === 'toggle_uniform') {
    const { player_id } = body
    if (!isUUID(player_id)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })

    const { data: current } = await admin.from('profiles').select('uniform, username, role').eq('club_id', clubId).eq('id', player_id as string).single()
    if (isPrivileged((current as { role?: string })?.role)) return ERR_PRIVILEGED()
    const nuevoValor = !((current as { uniform?: boolean })?.uniform ?? false)

    const { error } = await admin.from('profiles').update({ uniform: nuevoValor }).eq('club_id', clubId).eq('id', player_id as string)
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'toggle_uniform', detalles: { player_id, username: (current as { username?: string })?.username, uniform: nuevoValor }, ip })
    return NextResponse.json({ ok: true, uniform: nuevoValor, mensaje: nuevoValor ? 'Uniforme activado.' : 'Uniforme desactivado.' })
  }

  // ── Ausencia (viaje, lesión) ──────────────────────────────────────────────
  // Admin-only on purpose: if players set it themselves, anyone could shield
  // their rating on a whim. It only waives the "no se inscribió" penalty and
  // blocks self sign-up while active (lib/ausencia.ts). Any member, admins
  // included — they play too. `hasta` empty clears it.
  if (accion === 'marcar_ausencia') {
    const { player_id, hasta } = body
    if (!isUUID(player_id)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })

    const { data: target } = await admin
      .from('profiles').select('username, ausente_desde, ausente_hasta')
      .eq('club_id', clubId).eq('id', player_id as string).maybeSingle()
    if (!target) return NextResponse.json({ error: 'Jugador no encontrado' }, { status: 404 })
    const t = target as { username: string; ausente_desde: string | null; ausente_hasta: string | null }
    const hoy = fechaColombia()

    if (hasta === '' || hasta === null || hasta === undefined) {
      const { error } = await admin.from('profiles')
        .update({ ausente_desde: null, ausente_hasta: null })
        .eq('club_id', clubId).eq('id', player_id as string)
      if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
      await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'quitar_ausencia', detalles: { player_id, username: t.username }, ip })
      return NextResponse.json({ ok: true, mensaje: `Ausencia de ${t.username} quitada.` })
    }

    if (!isDate(hasta)) return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 })
    const max = fechaColombia(new Date(Date.now() + AUSENCIA_MAX_DIAS * 86400000))
    if ((hasta as string) < hoy) return NextResponse.json({ error: 'La fecha ya pasó' }, { status: 400 })
    if ((hasta as string) > max) return NextResponse.json({ error: `Máximo ${AUSENCIA_MAX_DIAS} días` }, { status: 400 })

    // Extending an absence in progress keeps its original start.
    const desde = t.ausente_desde && t.ausente_hasta && t.ausente_hasta >= hoy ? t.ausente_desde : hoy

    const { error } = await admin.from('profiles')
      .update({ ausente_desde: desde, ausente_hasta: hasta })
      .eq('club_id', clubId).eq('id', player_id as string)
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'marcar_ausencia', detalles: { player_id, username: t.username, desde, hasta }, ip })
    const hastaTxt = new Date((hasta as string) + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })
    return NextResponse.json({ ok: true, mensaje: `${t.username} ausente hasta el ${hastaTxt}.` })
  }

  // ── Actualizar posición del jugador (admin) ────────────────────────────────
  if (accion === 'actualizar_posicion') {
    const { player_id, posicion, posiciones } = body
    if (!isUUID(player_id)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })
    let posArr: string[]
    if (Array.isArray(posiciones)) {
      posArr = [...new Set(posiciones)].filter(isPosicion)
      if (posArr.length < 1 || posArr.length > 2) return NextResponse.json({ error: 'Elige 1 o 2 posiciones.' }, { status: 400 })
    } else if (isPosicion(posicion)) {
      posArr = [posicion]
    } else {
      return NextResponse.json({ error: 'Posición inválida' }, { status: 400 })
    }
    const { error } = await admin.from('profiles').update({ posicion: posArr[0], posiciones: posArr }).eq('club_id', clubId).eq('id', player_id as string)
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'actualizar_posicion', detalles: { player_id, posiciones: posArr }, ip })
    return NextResponse.json({ ok: true, mensaje: `Posición actualizada a ${posArr.join(' / ')}.` })
  }

  // ── ¿Se jugó el partido? — answer, score and evaluaciones in one step ─────
  // Posted by the card that appears an hour after kickoff (and by Historial).
  // "Sí" opens evaluaciones right away — they used to wait for a next-day cron —
  // and stores the score when one is sent. "No" closes everything and undoes
  // any rating already applied for the match.
  if (accion === 'cerrar_partido') {
    const { partido_id, jugado } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })
    if (typeof jugado !== 'boolean') return NextResponse.json({ error: 'jugado inválido' }, { status: 400 })

    const { data: pOwn } = await admin.from('partidos').select('id').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle()
    if (!pOwn) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })

    if (!jugado) {
      const { error } = await admin.from('partidos')
        .update({ jugado: false, cierre_procesado: true, evaluaciones_abiertas: false })
        .eq('id', partido_id as string).eq('club_id', clubId)
      if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
      try { await revertMatchRatings(admin, partido_id as string) } catch (e) { console.error('[rating] partido_no_jugado:', e) }
      await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'partido_no_jugado', detalles: { partido_id }, ip })
      return NextResponse.json({ ok: true, mensaje: 'Marcado como no jugado. No se abren votaciones.' })
    }

    const { error } = await admin.from('partidos')
      .update({ jugado: true, cierre_procesado: true })
      .eq('id', partido_id as string).eq('club_id', clubId)
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    // Open before saving the score: with votes open the rating step waits for
    // them to close, instead of applying now and missing the recognitions.
    let evals: Awaited<ReturnType<typeof abrirEvaluaciones>>
    try { evals = await abrirEvaluaciones(admin, partido_id as string, clubId, { soloPrimeraVez: true }) }
    catch (e) { return NextResponse.json({ error: safeError(e as Error) }, { status: 500 }) }

    let resultado: string | null = null
    if (traeResultado(body)) {
      const res = await guardarResultado(admin, partido_id as string, clubId, body)
      if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
      resultado = res.resultado
    }

    await logActivity({
      club_id: clubId, user_id: yo.id, username: yo.username, accion: 'partido_jugado',
      detalles: { partido_id, resultado, evaluaciones_abiertas: evals.abiertas, push_enviados: evals.push_enviados },
      ip,
    })
    const partes = ['Partido jugado ✓']
    if (resultado) partes.push(`resultado ${resultado}`)
    if (evals.abiertas) partes.push(`votaciones abiertas (${evals.push_enviados} notificados)`)
    return NextResponse.json({ ok: true, mensaje: partes.join(' · '), resultado, evaluaciones_abiertas: evals.abiertas })
  }

  // ── Registrar resultado del partido ───────────────────────────────────────
  if (accion === 'registrar_resultado') {
    const { partido_id } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })
    const res = await guardarResultado(admin, partido_id as string, clubId, body)
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'registrar_resultado', detalles: { partido_id, ...res.detalles }, ip })
    return NextResponse.json({ ok: true, mensaje: res.mensaje })
  }

  // ── Forzar notif apertura (debug) ────────────────────────────────────────
  if (accion === 'forzar_notif_apertura') {
    const { partido_id } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })
    const { data: partido } = await admin.from('partidos').select('dia_semana, fecha, hora, lugar').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle()
    if (!partido) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })
    const { data: clubProfiles } = await admin.from('profiles').select('id, email, username').eq('club_id', clubId).eq('aprobado', true).eq('baneado', false).neq('role', 'admin')
    const clubPlayerIds = (clubProfiles ?? []).map((p: { id: string }) => p.id)
    const { data: subs } = clubPlayerIds.length > 0
      ? await admin.from('push_subscriptions').select('endpoint, p256dh, auth, club_id').in('player_id', clubPlayerIds)
      : { data: [] }
    const { sendPush, isDeadPushError } = await import('@/lib/push')
    const diaSemana = (partido as { dia_semana?: string })?.dia_semana ?? ''
    const lugarPartido = (partido as { lugar?: string | null })?.lugar
    let enviados = 0
    for (const sub of subs ?? []) {
      try {
        await sendPush(sub, {
          title: '⚽ ¡Inscripciones abiertas!',
          body: `Ya puedes anotarte para el partido del ${diaSemana}${lugarPartido ? ` en 📍 ${lugarPartido}` : ''}. ¡Entra ahora!`,
          url: '/',
        })
        enviados++
      } catch (err) {
        if (isDeadPushError(err)) await admin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        else console.error('[admin] forzar_notif sendPush failed:', err)
      }
    }
    // Email all club players too
    const matchHora = (partido as { hora?: string })?.hora?.substring(0, 5) ?? '19:00'
    const fechaPartido = (partido as { fecha?: string })?.fecha ?? ''
    const clubNombre = getClubNombre(req)
    const { slugDeClub } = await import('@/lib/push')
    const clubSlug = await slugDeClub(clubId)
    for (const p of (clubProfiles ?? []) as { email?: string; username?: string }[]) {
      if (!p.email) continue
      try {
        await sendAperturaEmail({ email: p.email, username: p.username ?? '', diaSemana, fechaPartido, hora: matchHora, lugar: lugarPartido, clubNombre, clubSlug })
      } catch (err) { console.error('[admin] forzar_notif email failed:', err) }
    }
    await admin.from('partidos').update({ notif_apertura_sent: true }).eq('id', partido_id as string).eq('club_id', clubId)
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'forzar_notif_apertura', detalles: { partido_id, enviados }, ip })
    return NextResponse.json({ ok: true, mensaje: `Notificación apertura enviada a ${enviados} dispositivos.` })
  }

  // ── Abrir evaluaciones (+ push a jugadores confirmados) ───────────────────
  if (accion === 'abrir_evaluaciones') {
    const { partido_id } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })
    // The update inside is club-scoped and returns the row it touched; no row
    // means the partido isn't ours, and nobody gets notified.
    let r: Awaited<ReturnType<typeof abrirEvaluaciones>>
    try { r = await abrirEvaluaciones(admin, partido_id as string, clubId) }
    catch (e) { return NextResponse.json({ error: safeError(e as Error) }, { status: 500 }) }
    if (!r.abiertas) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'abrir_evaluaciones', detalles: { partido_id, push_enviados: r.push_enviados, jugadores_confirmados: r.jugadores }, ip })
    return NextResponse.json({ ok: true, mensaje: 'Evaluaciones abiertas y jugadores notificados.' })
  }

  // ── Recalcular todos los ratings desde cero ────────────────────────────────
  // Los rating_events viejos se calcularon con reglas anteriores (la falta
  // restaba en cada partido, el tope era 0.05, los pulgares no contaban). Esto
  // reconstruye el ledger completo replayando cada partido con el motor actual.
  // Superadmin: reescribe el número de todo el club.
  if (accion === 'recalcular_ratings') {
    const { reiniciar, desde_fecha } = body
    if (desde_fecha !== undefined && desde_fecha !== null && !isDate(desde_fecha)) {
      return NextResponse.json({ error: 'desde_fecha inválida' }, { status: 400 })
    }

    let r: Awaited<ReturnType<typeof recalcularRatings>>
    try {
      r = await recalcularRatings(admin, clubId, {
        reiniciar: reiniciar === true,
        desdeFecha: typeof desde_fecha === 'string' ? desde_fecha : null,
      })
    } catch (e) {
      console.error('[admin] recalcular_ratings:', e)
      return NextResponse.json(
        { error: `Recálculo interrumpido: ${(e as Error).message}. Es seguro volver a correrlo desde el principio.` },
        { status: 500 }
      )
    }

    // Un log por lote: si esto se corta a mitad, el rastro dice hasta dónde llegó.
    await logActivity({
      club_id: clubId, user_id: yo.id, username: yo.username,
      accion: 'recalcular_ratings',
      detalles: {
        reinicio: r.reiniciado,
        partidos: r.partidos_procesados,
        saltados: r.partidos_saltados.length,
        sigue_en: r.siguiente_fecha,
        terminado: r.siguiente_fecha === null,
      },
      ip,
    })

    return NextResponse.json({ ok: true, ...r })
  }

  // ── Quitar un reconocimiento ───────────────────────────────────────────────
  // Para la votación de chiste: 3 amigos votan "Aizaga" al mismo y queda con el
  // badge. Quitarlo borra el player_badges Y deja un veto, porque el conteo se
  // rehace entero desde el cron y desde el cierre, y sin el veto reaparece.
  if (accion === 'quitar_badge') {
    const { partido_id, player_id, badge_id, motivo } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })
    if (!isUUID(player_id)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })
    if (!isString(badge_id, 1, 40)) return NextResponse.json({ error: 'badge_id inválido' }, { status: 400 })
    if (motivo !== undefined && motivo !== null && !isString(motivo, 0, 200)) {
      return NextResponse.json({ error: 'Motivo demasiado largo (máx 200 caracteres)' }, { status: 400 })
    }

    // El partido tiene que ser de este club: sin esto un admin podría borrarle
    // reconocimientos a otro club pasando un id ajeno.
    const { data: pOwn } = await admin
      .from('partidos').select('id').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle()
    if (!pOwn) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })

    const { data: badgeRow } = await admin
      .from('player_badges')
      .select('id, badge_nombre, badge_emoji')
      .eq('club_id', clubId)
      .eq('partido_id', partido_id as string)
      .eq('player_id', player_id as string)
      .eq('badge_id', badge_id as string)
      .maybeSingle()
    if (!badgeRow) return NextResponse.json({ error: 'Ese jugador no tiene ese reconocimiento en este partido' }, { status: 404 })

    const { error: vetoErr } = await admin.from('badges_revocados').upsert({
      club_id: clubId,
      partido_id,
      player_id,
      badge_id,
      motivo: typeof motivo === 'string' && motivo.trim() ? motivo.trim().slice(0, 200) : null,
      revocado_por: yo.id,
    }, { onConflict: 'partido_id,player_id,badge_id' })
    if (vetoErr) return NextResponse.json({ error: safeError(vetoErr) }, { status: 500 })

    const { error: delErr } = await admin.from('player_badges').delete().eq('id', (badgeRow as { id: string }).id)
    if (delErr) return NextResponse.json({ error: safeError(delErr) }, { status: 500 })

    // El badge mueve el rating (±STEP según el signo), así que el delta del
    // partido queda mal hasta recalcularlo. Revertir y reaplicar es la misma
    // secuencia que usa guardarResultado.
    try {
      await revertMatchRatings(admin, partido_id as string)
      await applyMatchRatings(admin, partido_id as string)
    } catch (e) { console.error('[rating] quitar_badge:', e) }

    // Avisarle al dueño. Si el badge aparece en su perfil y luego desaparece
    // sin explicación, el que pregunta es él.
    const b = badgeRow as { badge_nombre: string; badge_emoji: string }
    const motivoLimpio = typeof motivo === 'string' && motivo.trim() ? motivo.trim().slice(0, 200) : null
    const avisado = await avisarBadgeRemovido(admin, {
      clubId, playerId: player_id as string,
      badgeNombre: b.badge_nombre, badgeEmoji: b.badge_emoji,
      motivo: motivoLimpio, clubNombre: getClubNombre(req),
    })

    await logActivity({
      club_id: clubId, user_id: yo.id, username: yo.username, accion: 'quitar_badge',
      detalles: { partido_id, player_id, badge_id, motivo: motivoLimpio, ...avisado }, ip,
    })
    return NextResponse.json({
      ok: true,
      mensaje: `Reconocimiento "${b.badge_nombre}" quitado.`,
    })
  }

  // ── Restaurar un reconocimiento quitado ────────────────────────────────────
  // Sin esto, deshacer un clic equivocado obliga a reabrir la votación entera,
  // que borra los badges de todo el partido.
  if (accion === 'restaurar_badge') {
    const { partido_id, player_id, badge_id } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })
    if (!isUUID(player_id)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })
    if (!isString(badge_id, 1, 40)) return NextResponse.json({ error: 'badge_id inválido' }, { status: 400 })

    const { data: pOwn } = await admin
      .from('partidos').select('id, evaluaciones_abiertas').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle()
    if (!pOwn) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })

    const { error: delErr } = await admin.from('badges_revocados').delete()
      .eq('club_id', clubId)
      .eq('partido_id', partido_id as string)
      .eq('player_id', player_id as string)
      .eq('badge_id', badge_id as string)
    if (delErr) return NextResponse.json({ error: safeError(delErr) }, { status: 500 })

    // Volver a contar re-asigna el badge si los votos siguen alcanzando. Con la
    // votación abierta no se cuenta nada todavía, así que solo se levanta el veto.
    if ((pOwn as { evaluaciones_abiertas?: boolean }).evaluaciones_abiertas) {
      await logActivity({
        club_id: clubId, user_id: yo.id, username: yo.username, accion: 'restaurar_badge',
        detalles: { partido_id, player_id, badge_id, recontado: false }, ip,
      })
      return NextResponse.json({ ok: true, mensaje: 'Veto levantado. Se asignará cuando cierre la votación.' })
    }

    const { badges_asignados } = await tallyAndAssign(admin, partido_id as string)
    try {
      await revertMatchRatings(admin, partido_id as string)
      await applyMatchRatings(admin, partido_id as string)
    } catch (e) { console.error('[rating] restaurar_badge:', e) }

    await logActivity({
      club_id: clubId, user_id: yo.id, username: yo.username, accion: 'restaurar_badge',
      detalles: { partido_id, player_id, badge_id, recontado: true, badges_asignados }, ip,
    })
    return NextResponse.json({ ok: true, mensaje: 'Reconocimiento restaurado.' })
  }

  // ── Guardar foto del partido ───────────────────────────────────────────────
  // ── Fondo: el renglón de un partido ──────────────────────────────────────
  // Aporte (se recogió), sin_recoger (ese partido no aportó) o pendiente
  // (alguien la tiene y no la ha entregado). Uno solo por partido: lo garantiza
  // el índice único parcial de la tabla.
  if (accion === 'fondo_partido') {
    const { partido_id, tipo, monto, encargado_id, concepto } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })
    if (tipo !== 'aporte' && tipo !== 'sin_recoger' && tipo !== 'pendiente') {
      return NextResponse.json({ error: 'tipo inválido' }, { status: 400 })
    }
    if (tipo === 'aporte' && !isIntInRange(monto, 1, FONDO_MONTO_MAX)) {
      return NextResponse.json({ error: 'Monto inválido' }, { status: 400 })
    }
    const conceptoTxt = limpiarConcepto(concepto)
    if (conceptoTxt === false) return ERR_CONCEPTO()
    const encargado = await resolverEncargado(admin, clubId, encargado_id)
    if (encargado === false) return ERR_ENCARGADO()

    // La fecha sale del partido, no del cliente: por definición es la misma, y
    // dos fechas que pueden discrepar acaban discrepando.
    const { data: p } = await admin.from('partidos')
      .select('id, fecha').eq('id', partido_id as string).eq('club_id', clubId).maybeSingle()
    if (!p) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })

    const fila = {
      club_id: clubId,
      fecha: (p as { fecha: string }).fecha,
      tipo: tipo as string,
      monto: tipo === 'aporte' ? Math.round(Number(monto)) : 0,
      partido_id: partido_id as string,
      encargado_id: encargado,
      concepto: conceptoTxt,
      created_by: yo.id,
    }

    // Sin `upsert`: el índice único es PARCIAL (solo sobre los tres tipos de
    // partido) y PostgREST no puede nombrar un índice parcial como árbitro de
    // ON CONFLICT. Se busca y se decide. El índice igual sigue haciendo falta:
    // si dos admins registran el mismo partido a la vez, rechaza al segundo.
    const { data: ya } = await admin.from('fondo_movimientos')
      .select('id').eq('club_id', clubId).eq('partido_id', partido_id as string)
      .in('tipo', ['aporte', 'sin_recoger', 'pendiente']).maybeSingle()

    const { error } = ya
      ? await admin.from('fondo_movimientos').update(fila).eq('id', (ya as { id: string }).id).eq('club_id', clubId)
      : await admin.from('fondo_movimientos').insert(fila)
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'fondo_partido', detalles: { partido_id, tipo, monto: fila.monto }, ip })
    return NextResponse.json({ ok: true, mensaje: 'Fondo del partido guardado.' })
  }

  // ── Fondo: gasto ─────────────────────────────────────────────────────────
  if (accion === 'fondo_gasto') {
    const { fecha, monto, concepto, encargado_id } = body
    if (!isDate(fecha)) return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 })
    if (!isIntInRange(monto, 1, FONDO_MONTO_MAX)) {
      return NextResponse.json({ error: 'Monto inválido' }, { status: 400 })
    }
    // Obligatorio: un gasto sin concepto es plata que se fue y nadie sabe en qué.
    if (!isSingleLine(concepto, 1, FONDO_CONCEPTO_MAX)) return ERR_CONCEPTO()
    const encargado = await resolverEncargado(admin, clubId, encargado_id)
    if (encargado === false) return ERR_ENCARGADO()

    // Llega positivo y se guarda negado, acá y en ningún otro lado. Que la UI
    // tenga que acordarse del signo es exactamente cómo se registra un gasto
    // que termina sumando al fondo.
    const { error } = await admin.from('fondo_movimientos').insert({
      club_id: clubId, fecha: fecha as string, tipo: 'gasto',
      monto: -Math.round(Number(monto)),
      partido_id: null, encargado_id: encargado,
      concepto: (concepto as string).trim(), created_by: yo.id,
    })
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'fondo_gasto', detalles: { fecha, monto, concepto }, ip })
    return NextResponse.json({ ok: true, mensaje: 'Gasto registrado.' })
  }

  // ── Fondo: ajuste ────────────────────────────────────────────────────────
  // Para cuadrar contra el saldo real de la cuenta. El monto va FIRMADO: en
  // palabras del usuario, "aveces algo pasa y pues, no sabemos con exactitud",
  // y eso puede ser de más o de menos.
  if (accion === 'fondo_ajuste') {
    const { fecha, monto, concepto } = body
    if (!isDate(fecha)) return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 })
    const n = Math.round(Number(monto))
    if (!Number.isFinite(n) || n === 0 || Math.abs(n) > FONDO_MONTO_MAX) {
      return NextResponse.json({ error: 'Monto inválido (no puede ser 0)' }, { status: 400 })
    }
    if (!isSingleLine(concepto, 1, FONDO_CONCEPTO_MAX)) return ERR_CONCEPTO()

    const { error } = await admin.from('fondo_movimientos').insert({
      club_id: clubId, fecha: fecha as string, tipo: 'ajuste', monto: n,
      partido_id: null, encargado_id: null,
      concepto: (concepto as string).trim(), created_by: yo.id,
    })
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'fondo_ajuste', detalles: { fecha, monto: n, concepto }, ip })
    return NextResponse.json({ ok: true, mensaje: 'Ajuste registrado.' })
  }

  // ── Fondo: borrar un movimiento ──────────────────────────────────────────
  if (accion === 'fondo_borrar') {
    const { id } = body
    if (!isUUID(id)) return NextResponse.json({ error: 'id inválido' }, { status: 400 })

    const { error } = await admin.from('fondo_movimientos')
      .delete().eq('id', id as string).eq('club_id', clubId)
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'fondo_borrar', detalles: { id }, ip })
    return NextResponse.json({ ok: true, mensaje: 'Movimiento borrado.' })
  }

  if (accion === 'guardar_foto_partido') {
    const { partido_id, foto_url } = body
    if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })
    if (!isString(foto_url, 1, 2048)) return NextResponse.json({ error: 'URL inválida' }, { status: 400 })
    try { new URL(foto_url as string) } catch { return NextResponse.json({ error: 'URL inválida' }, { status: 400 }) }

    const { error } = await admin.from('partidos').update({ foto_url }).eq('id', partido_id as string).eq('club_id', clubId)
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'guardar_foto_partido', detalles: { partido_id }, ip })
    return NextResponse.json({ ok: true, mensaje: 'Foto guardada.' })
  }

  // ── Guardar setting ────────────────────────────────────────────────────────
  if (accion === 'guardar_setting') {
    const { key, value } = body
    const ALLOWED_KEYS = [
      ...MODULO_KEYS, 'usuarios_pueden_cambiar_username', 'wrapped_publico',
      'club_nombre', 'club_ciudad',
      'hora_promo_invitados', 'ubicaciones',
      ...GAME_CONFIG_KEYS,
      ...NOTIF_CHANNEL_KEYS,
      ...RECO_CONFIG_KEYS,
      ...FALTAS_CONFIG_KEYS,
      ...FONDO_CONFIG_KEYS,
    ]
    if (typeof key !== 'string' || !ALLOWED_KEYS.includes(key)) {
      return NextResponse.json({ error: 'Clave inválida' }, { status: 400 })
    }
    const esModulo = (MODULO_KEYS as readonly string[]).includes(key)
    if (esModulo || key === 'club_nombre' || key === 'club_ciudad') {
      if (yo.role !== 'superadmin') return NextResponse.json({ error: 'Acción reservada para superadmin' }, { status: 403 })
    }
    if (esModulo && ![true, false, 'true', 'false'].includes(value as boolean | string)) {
      return NextResponse.json({ error: 'Valor inválido' }, { status: 400 })
    }
    if (key === 'club_nombre' || key === 'club_ciudad') {
      const texto = typeof value === 'string' ? value.trim() : ''
      const columna = key === 'club_nombre' ? 'nombre' : 'ciudad'
      const valido = key === 'club_nombre'
        ? isSingleLine(texto, 1, 40)
        : texto === '' || isSingleLine(texto, 1, 60)
      if (!valido) {
        return NextResponse.json({ error: key === 'club_nombre' ? 'El nombre va de 1 a 40 caracteres, en una línea' : 'Ciudad inválida' }, { status: 400 })
      }
      const { error } = await admin.from('clubs').update({ [columna]: texto || null }).eq('id', clubId)
      if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
      await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'guardar_setting', detalles: { key, value: texto }, ip })
      return NextResponse.json({ ok: true, mensaje: key === 'club_nombre'
        ? 'Nombre guardado. Puede tardar hasta 5 minutos en verse en toda la app.'
        : 'Ciudad guardada.' })
    }
    // Game configuration is superadmin-only
    if ((GAME_CONFIG_KEYS as readonly string[]).includes(key) && yo.role !== 'superadmin') {
      return NextResponse.json({ error: 'Configuración de juego reservada para superadmin' }, { status: 403 })
    }
    if (typeof value === 'string' && value.length > 500) {
      return NextResponse.json({ error: 'Valor demasiado largo (máx 500 caracteres)' }, { status: 400 })
    }
    // Booleans stored as bool, strings stored as string
    const storedValue = typeof value === 'string' && value !== 'true' && value !== 'false'
      ? value
      : value === true || value === 'true'
    const { error } = await admin.from('app_settings').upsert({
      club_id: clubId,
      key,
      value: storedValue,
      updated_at: new Date().toISOString(),
      updated_by: yo.id,
    }, { onConflict: 'club_id,key' })
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'guardar_setting', detalles: { key, value }, ip })
    return NextResponse.json({ ok: true, mensaje: `${key} → ${value}` })
  }

  // ── Guardar insignias (badges) del club ────────────────────────────────────
  if (accion === 'guardar_badges') {
    const badges = sanitizeBadges(body.badges)
    if (!badges) {
      return NextResponse.json({ error: 'Insignias inválidas. Cada una necesita id y nombre únicos (máx 30).' }, { status: 400 })
    }
    const { error } = await admin.from('app_settings').upsert({
      club_id: clubId,
      key: BADGES_SETTING_KEY,
      value: badges,
      updated_at: new Date().toISOString(),
      updated_by: yo.id,
    }, { onConflict: 'club_id,key' })
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'guardar_badges', detalles: { count: badges.length }, ip })
    return NextResponse.json({ ok: true, mensaje: `${badges.length} insignias guardadas.`, badges })
  }

  // ── Guardar rangos de rating (tiers) del club ──────────────────────────────
  if (accion === 'guardar_tiers') {
    const tiers = sanitizeTiers(body.tiers)
    if (!tiers) {
      return NextResponse.json({ error: 'Rangos inválidos. Cada uno necesita nombre y un mínimo entre 1 y 5 (máx 12).' }, { status: 400 })
    }
    const { error } = await admin.from('app_settings').upsert({
      club_id: clubId,
      key: TIERS_SETTING_KEY,
      value: tiers,
      updated_at: new Date().toISOString(),
      updated_by: yo.id,
    }, { onConflict: 'club_id,key' })
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'guardar_tiers', detalles: { count: tiers.length }, ip })
    return NextResponse.json({ ok: true, mensaje: `${tiers.length} rangos guardados.`, tiers })
  }

  // ── Colores del club (solo superadmin) ─────────────────────────────────────
  // parseTema es la validación de seguridad: lo guardado termina dentro de un
  // <style> en el HTML de todo el club. Ver lib/tema.ts.
  if (accion === 'guardar_tema') {
    const tema = parseTema(body.tema)
    if (!tema) return NextResponse.json({ error: 'Colores inválidos. Usa colores #rrggbb y un fondo de la lista.' }, { status: 400 })
    const { error } = await admin.from('app_settings').upsert({
      club_id: clubId,
      key: TEMA_KEY,
      value: tema,
      updated_at: new Date().toISOString(),
      updated_by: yo.id,
    }, { onConflict: 'club_id,key' })
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
    olvidarTemaClub(clubId)
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'guardar_tema', detalles: { ...tema }, ip })
    return NextResponse.json({ ok: true, mensaje: 'Colores guardados.', tema })
  }

  // ── Enviar email de prueba ─────────────────────────────────────────────────
  if (accion === 'enviar_email_prueba') {
    const { email } = body
    if (!isEmail(email)) return NextResponse.json({ error: 'Email inválido' }, { status: 400 })
    const result = await sendTestEmail({ email: (email as string).trim().toLowerCase(), clubNombre: getClubNombre(req) })
    if (!result.ok) return NextResponse.json({ error: result.error ?? 'Error enviando email' }, { status: 500 })
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'enviar_email_prueba', detalles: { email }, ip })
    return NextResponse.json({ ok: true, mensaje: `Email de prueba enviado a ${email}`, id: result.id })
  }

  // ── Enviar notificación de prueba (push + email al admin actual) ───────────
  if (accion === 'enviar_notif_prueba') {
    const { data: me } = await admin.from('profiles').select('email, username').eq('id', yo.id).single()
    const { data: subs } = await admin.from('push_subscriptions').select('endpoint, p256dh, auth, club_id').eq('player_id', yo.id)
    const { sendPush: sendPushFn, isDeadPushError: isDeadFn } = await import('@/lib/push')
    let pushOk = 0, pushFail = 0
    for (const sub of subs ?? []) {
      try {
        await sendPushFn(sub, { title: '🔔 Prueba de notificación', body: 'Si ves esto, el push funciona.', url: '/admin' })
        pushOk++
      } catch (err) {
        pushFail++
        if (isDeadFn(err)) await admin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        else console.error('[notif_prueba] push fail', err)
      }
    }
    const emailRes = (me as { email?: string } | null)?.email
      ? await sendTestEmail({ email: (me as { email: string }).email, clubNombre: getClubNombre(req) })
      : { ok: false, error: 'sin email' }
    await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'enviar_notif_prueba', detalles: { pushOk, pushFail, subs: (subs ?? []).length, emailOk: emailRes.ok }, ip })
    return NextResponse.json({ ok: true, pushOk, pushFail, subsTotal: (subs ?? []).length, emailOk: emailRes.ok, emailError: emailRes.ok ? undefined : (emailRes as { error?: string }).error })
  }

  // ── Correo de mudanza: una sola vez por persona ───────────────────────────
  if (accion === 'aviso_mudanza') {
    const [perfiles, previos] = await Promise.all([
      leerTodo((d, h) => admin.from('profiles').select('id, email, username').eq('club_id', clubId).eq('baneado', false).order('id').range(d, h)),
      admin.from('activity_log').select('detalles').eq('club_id', clubId).eq('accion', 'aviso_mudanza'),
    ])
    if (perfiles.length === 0) return NextResponse.json({ error: 'No se pudo leer la lista de jugadores' }, { status: 500 })
    // Sin saber a quién ya se le envió, no se envía: mejor repetir el botón que el correo.
    if (previos.error) return NextResponse.json({ error: safeError(previos.error) }, { status: 500 })
    const ya = new Set((previos.data ?? []).flatMap(l => (l.detalles as { ids?: string[] } | null)?.ids ?? []))
    const faltan = (perfiles as { id: string; email: string | null; username: string }[]).filter(p => p.email && !ya.has(p.id))
    if (faltan.length === 0) return NextResponse.json({ ok: true, mensaje: 'Ya se les envió a todos.' })

    const { slugDeClub } = await import('@/lib/push')
    // Resend acepta 100 por llamada, y 100 al día en el plan gratis: el resto sale al volver a tocar.
    const tanda = faltan.slice(0, 100)
    const envio = await sendMudanzaEmails({
      personas: tanda.map(p => ({ email: p.email as string, username: p.username })),
      clubNombre: getClubNombre(req), clubSlug: await slugDeClub(clubId),
      clave: `mudanza-${clubId}-${ya.size}`,
    })
    if (!envio.ok) return NextResponse.json({ error: `No se envió ningún correo: ${envio.error}` }, { status: 502 })

    // Directo y no con logActivity: ese calla los errores, y de este registro depende no repetir.
    const { error: logErr } = await admin.from('activity_log').insert({
      club_id: clubId, user_id: yo.id, username: yo.username, accion: 'aviso_mudanza',
      detalles: { enviados: tanda.length, ids: tanda.map(p => p.id) }, ip,
    })
    const resto = faltan.length - tanda.length
    return NextResponse.json({
      ok: true,
      mensaje: `Correo enviado a ${tanda.length} personas.`
        + (resto ? ` Faltan ${resto}: vuelve a tocar el botón mañana.` : '')
        + (logErr ? ' No se pudo guardar el registro: no vuelvas a tocar el botón.' : ''),
    })
  }

  // ── Disparar cron manualmente ──────────────────────────────────────────────
  if (accion === 'disparar_cron') {
    const secret = process.env.CRON_SECRET
    if (!secret) return NextResponse.json({ error: 'CRON_SECRET no configurado' }, { status: 500 })
    const base = process.env.NEXT_PUBLIC_SITE_URL || `https://${req.headers.get('host')}`
    try {
      const r = await fetch(`${base}/api/cron/notificaciones?club=${clubId}`, { headers: { Authorization: `Bearer ${secret}` } })
      await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'disparar_cron_manual', detalles: { status: r.status }, ip })
      return NextResponse.json({ ok: r.ok })
    } catch (e) {
      return NextResponse.json({ error: 'Error llamando cron: ' + (e instanceof Error ? e.message : String(e)) }, { status: 500 })
    }
  }

  return NextResponse.json({ error: 'Acción no reconocida' }, { status: 400 })
}
