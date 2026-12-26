import { MODULO_KEYS, moduloActivo } from '@/lib/modulos'
import { MBAFC_CLUB_ID, getClubNombre } from '@/lib/club'
import { moduloActivoClub, moduloApagado } from '@/lib/modulosServidor'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { miembroActual } from '@/lib/miembro'
import { leerTodo } from '@/lib/paginar'
import { calcularVentanaPartido } from '@/lib/partidos'
import { getClubBadges } from '@/lib/categorias'
import { fechaColombia } from '@/lib/promoHora'
import {
  calcularWrapped,
  type WPartido, type WEvento, type WEquipo, type WEquipoJugador,
  type WBadge, type WPulgar, type WInscripcion, type WPerfil, type WBaja, type WInvitado,
} from '@/lib/wrapped'

export const dynamic = 'force-dynamic'

/** Interruptor en Ajustes → Club. Cerrado, solo lo ven los admins (para revisarlo antes). */
export const WRAPPED_KEY = 'wrapped_publico'

// GET /api/wrapped?anio=2026[&jugador=username]   → el resumen
// GET /api/wrapped?estado=1                        → { visible, anio } (barato, para el inicio)
//
// Todo se calcula en el servidor y con el club del perfil: los pulgares de la
// gente solo salen como totales, y el cliente no puede leer esas tablas.
export async function GET(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  if (!yo.aprobado) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const clubId = yo.club_id
  // Cerrado lo ven los admins y el superadmin (vista previa). Estuvo solo
  // para el superadmin unas horas el 2026-12-09; el usuario lo reabrió a admins.
  const esAdmin = yo.role === 'admin' || yo.role === 'superadmin'

  const { data: setting } = await admin.from('app_settings').select('value')
    .eq('club_id', clubId).eq('key', WRAPPED_KEY).maybeSingle()
  const publico = (setting as { value?: unknown } | null)?.value === true
  const anioHoy = Number(fechaColombia(new Date()).slice(0, 4))

  const sp = req.nextUrl.searchParams
  if (!(await moduloActivoClub(admin, clubId, 'usar_wrapped'))) {
    return sp.get('estado') ? NextResponse.json({ visible: false, publico: false, anio: anioHoy }) : moduloApagado()
  }
  if (sp.get('estado')) {
    return NextResponse.json({ visible: publico || esAdmin, publico, anio: anioHoy })
  }
  if (!publico && !esAdmin) {
    return NextResponse.json({ error: 'El Wrapped todavía no está abierto. ¡Pronto!' }, { status: 403 })
  }

  const anioRaw = Number(sp.get('anio') ?? anioHoy)
  const anio = Number.isInteger(anioRaw) && anioRaw >= 2020 && anioRaw <= anioHoy ? anioRaw : anioHoy
  const hasta = `${anio}-12-31`

  // Todo el club hasta fin de año: "tu primer partido" puede ser de antes.
  const [partidosRaw, eventos, equipos, equipoJugadores, badges, pulgaresRaw, inscripciones, perfiles, badgeConfig, bajasRaw, invitados] = await Promise.all([
    leerTodo<{ id: string; fecha: string; hora: string | null; hora_apertura: string | null; dias_antes_apertura: number | null; tipo: string | null; goles_a: number | null; goles_b: number | null; foto_url: string | null; jugado: boolean | null }>(
      (d, h) => admin.from('partidos').select('id, fecha, hora, hora_apertura, dias_antes_apertura, tipo, goles_a, goles_b, foto_url, jugado')
        .eq('club_id', clubId).lte('fecha', hasta).order('id').range(d, h)),
    leerTodo<WEvento>((d, h) => admin.from('rating_events').select('player_id, partido_id, delta, motivos, rating_after')
      .eq('club_id', clubId).order('id').range(d, h)),
    leerTodo<WEquipo>((d, h) => admin.from('equipos').select('id, partido_id, nombre, color')
      .eq('club_id', clubId).order('id').range(d, h)),
    leerTodo<WEquipoJugador>((d, h) => admin.from('equipo_jugadores').select('equipo_id, player_id')
      .eq('club_id', clubId).order('id').range(d, h)),
    leerTodo<WBadge>((d, h) => admin.from('player_badges').select('player_id, partido_id, badge_id')
      .eq('club_id', clubId).order('id').range(d, h)),
    leerTodo<WPulgar & { partido_id: string }>((d, h) => admin.from('player_thumbs').select('votado_id, value, partido_id')
      .eq('club_id', clubId).order('id').range(d, h)),
    leerTodo<WInscripcion>((d, h) => admin.from('inscripciones').select('player_id, partido_id, estado, created_at, added_by')
      .eq('club_id', clubId).order('id').range(d, h)),
    leerTodo<WPerfil>((d, h) => admin.from('profiles').select('id, username, avatar_url, created_at')
      .eq('club_id', clubId).order('id').range(d, h)),
    getClubBadges(admin, clubId),
    // Salidas: al salirse se borra la inscripción, así que el único rastro es
    // el registro de actividad. Solo las que hizo el jugador (`baja_partido`),
    // no las de un admin sacando a alguien (`remover_partido`).
    leerTodo<{ user_id: string | null; created_at: string; detalles: { partido_id?: unknown } | null }>(
      (d, h) => admin.from('activity_log').select('user_id, created_at, detalles')
        .eq('club_id', clubId).eq('accion', 'baja_partido')
        .gte('created_at', `${anio - 1}-12-31T00:00:00Z`).lte('created_at', `${anio + 1}-01-01T12:00:00Z`)
        .order('id').range(d, h)),
    leerTodo<WInvitado>((d, h) => admin.from('invitados').select('partido_id, nombre, estado')
      .eq('club_id', clubId).order('id').range(d, h)),
  ])
  const bajas: WBaja[] = bajasRaw.flatMap(b => b.user_id ? [{
    player_id: b.user_id,
    partido_id: typeof b.detalles?.partido_id === 'string' ? b.detalles.partido_id : null,
    created_at: b.created_at,
  }] : [])

  const partidos: WPartido[] = partidosRaw
    .filter(p => p.jugado !== false)
    .map(p => {
      let abre_ms: number | null = null
      try { abre_ms = calcularVentanaPartido(p).abreEn.getTime() } catch { /* sin horario: no hay rapidez */ }
      return { id: p.id, fecha: p.fecha, tipo: p.tipo, goles_a: p.goles_a, goles_b: p.goles_b, foto_url: p.foto_url, abre_ms }
    })
  const fechaDe = new Map(partidos.map(p => [p.id, p.fecha]))
  const pulgares = pulgaresRaw.filter(t => (fechaDe.get(t.partido_id) ?? '').startsWith(String(anio)))

  // `delta` y `rating_after` son numeric: se fuerzan a número por si algún
  // día PostgREST los manda como texto (sumar "0.02" + "0.02" da "0.020.02").
  const eventosNum = eventos.map(ev => ({
    ...ev, delta: Number(ev.delta), rating_after: ev.rating_after == null ? null : Number(ev.rating_after),
  }))

  // Lo apagado no sale: se calcula como si no hubiera datos (nada se borra).
  const { data: modRows, error: errMods } = await admin.from('app_settings').select('key, value').eq('club_id', clubId).in('key', [...MODULO_KEYS])
  if (errMods) return NextResponse.json({ error: 'Error interno. Intenta de nuevo.' }, { status: 500 })
  const mods = Object.fromEntries((modRows ?? []).map(r => [(r as { key: string }).key, (r as { value: unknown }).value]))
  const conRating = moduloActivo(mods, 'usar_rating')
  const conVotacion = moduloActivo(mods, 'usar_votacion')

  const { club, jugadores } = calcularWrapped({
    anio, partidos, equipos, equipoJugadores, inscripciones, perfiles, bajas,
    eventos: conRating ? eventosNum : eventosNum.map(ev => ({ ...ev, rating_after: null })),
    badges: conVotacion ? badges : [],
    pulgares: conVotacion && moduloActivo(mods, 'usar_pulgares') ? pulgares : [],
    invitados: moduloActivo(mods, 'usar_invitados') ? invitados : [],
    badgeConfig: badgeConfig.map(b => ({ id: b.id, emoji: b.emoji, nombre: b.nombre, signo: b.signo })),
  })

  // De quién: el propio, o (solo admins) el de otro jugador, para revisarlo.
  let objetivo = yo.id
  const pedido = sp.get('jugador')
  if (pedido && esAdmin) {
    const p = perfiles.find(x => x.username.toLowerCase() === pedido.toLowerCase())
    if (p) objetivo = p.id
  }

  return NextResponse.json({
    anio,
    // Para los textos: MBA conserva los suyos; los demás llevan su nombre.
    esMBA: clubId === MBAFC_CLUB_ID,
    clubNombre: getClubNombre(req),
    publico,
    es_admin: esAdmin,
    yo: jugadores.get(objetivo) ?? null,
    club,
    // Para el selector del admin: quiénes tienen Wrapped este año.
    jugadores: esAdmin ? [...jugadores.values()].map(j => j.username).sort((a, b) => a.localeCompare(b)) : undefined,
  })
}
