'use client'

import { moduloActivo } from '@/lib/modulos'
import { useState, useEffect, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { cargarMiembro, type MiembroCliente } from '@/lib/miembroCliente'
import { ErrorReintentar } from '@/components/ErrorReintentar'
import Link from 'next/link'
import { calcularVentanaPartido } from '@/lib/partidos'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { colorLabel } from '@/lib/design'
import { useClub } from '@/hooks/useClub'
import { EvaluationCTA } from '@/components/EvaluationCTA'
import { MatchResultCard, type MatchBadge, type MovimientoPuntaje } from '@/components/MatchResultCard'
import { useInstallState, InstallInterstitial, InstallNagModal, InstallBanner } from '@/components/InstallGate'
import { MisInvitados } from '@/components/MisInvitados'
import { AlineacionVoto } from '@/components/AlineacionVoto'
import { esHoraDePartido, fechaColombia } from '@/lib/promoHora'
import { CierrePartidoCard } from '@/components/admin/CierrePartidoCard'
import { AvisoFoto } from '@/components/AvisoFoto'
import { BannerWrapped } from '@/components/BannerWrapped'

interface Partido {
  id: string
  fecha: string
  dia_semana: string
  hora?: string
  hora_apertura?: string
  dias_antes_apertura?: number
  cupos_total?: number
  equipos_confirmados?: boolean
  evaluaciones_abiertas?: boolean
  foto_url?: string | null
  goles_a?: number | null
  goles_b?: number | null
  resultado?: string | null
  tipo?: string | null
  lugar?: string | null
  puntos_blanco?: number | null
  puntos_negro?: number | null
  puntos_morado?: number | null
}

// Era una copia de MatchBadge que ya se había quedado sin `votos` ni
// `avatar_url`: el home cargaba los datos y la tarjeta no los veía. Se usa el
// tipo de la tarjeta, que es quien manda.
type Badge = MatchBadge

interface EquipoJugador {
  id: string
  username: string
  avatar_url: string | null
  posicion: string
  habilidad: number
}

interface Equipo {
  id: string
  nombre: 'A' | 'B'
  color: 'blanco' | 'negro'
  confirmado: boolean
  portero_fijo: boolean
  portero_fijo_id: string | null
  rotacion_banca: string[] | null
  rotacion_portero: string[] | null
  jugadores: EquipoJugador[]
}

interface Inscripcion {
  id: string
  player_id: string
  estado: 'confirmado' | 'espera'
  posicion_espera: number | null
  profiles: { username: string }
}

interface Invitado {
  id: string
  nombre: string
  estado: 'espera' | 'confirmado'
  posicion_espera: number | null
}

interface InvitadoPublico {
  id: string
  nombre: string
  estado: 'espera' | 'confirmado'
  posicion_espera: number | null
  player_id: string
  profiles: { username: string }
}

interface VentanaInfo {
  abierta: boolean
  partido: Partido | null
  abreEn: string | null
  msHastaAbre: number
  proximoPartido?: { dia_semana: string; fecha: string } | null
  abreEnDate?: string | null  // ISO string of when inscriptions open
}

// ── Schedule display derived from REAL match data (never free-text settings) ──
function formatHora12(hora?: string | null): string {
  if (!hora) return ''
  const [h, m] = hora.split(':').map(Number)
  if (isNaN(h)) return ''
  const ampm = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(m || 0).padStart(2, '0')} ${ampm}`
}

export default function HomePage() {
  const supabase = createClient()
  const club = useClub()
  const [yo, setYo] = useState<MiembroCliente | null>(null)
  const [profile, setProfile] = useState<{ username: string; role: string; baneado: boolean; avatar_url: string | null } | null>(null)
  const [ventana, setVentana] = useState<VentanaInfo | null>(null)
  const [inscripciones, setInscripciones] = useState<Inscripcion[]>([])
  const [miInscripcion, setMiInscripcion] = useState<Inscripcion | null>(null)
  const [loading, setLoading] = useState(true)
  const [fallo, setFallo] = useState(false)
  const [inscribiendose, setInscribiendose] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [misInvitados, setMisInvitados] = useState<Invitado[]>([])
  const [todosInvitados, setTodosInvitados] = useState<InvitadoPublico[]>([])
  const [countdown, setCountdown] = useState('')
  const [ultimoPartido, setUltimoPartido] = useState<{ partido: Partido; inscripciones: Inscripcion[]; badges: Badge[]; movimientos: MovimientoPuntaje[] } | null>(null)
  const [misEquipos, setMisEquipos] = useState<{ equipos: Equipo[]; miEquipo: Equipo | null; partido_id: string } | null>(null)
  const [partidosAbiertos, setPartidosAbiertos] = useState<Partido[]>([])
  const [partidosJugados, setPartidosJugados] = useState(0)
  const partidoSelIdRef = useRef<string | null>(null)
  const abreEnRef = useRef<Date | null>(null)
  const [pushPermission, setPushPermission] = useState<NotificationPermission | null>(null)
  const install = useInstallState()
  // Shown before signing up when the app isn't installed — nags, then lets them through.
  const [nagAbierto, setNagAbierto] = useState(false)

  useEffect(() => {
    if ('Notification' in window) setPushPermission(Notification.permission)
  }, [])

  // Auto-heal: if push already granted, silently refresh the subscription.
  // Repairs subs minted under a rotated VAPID key (otherwise 403 forever), and
  // registers this device for the active club's profile.
  const perfilId = yo?.perfil.id
  useEffect(() => {
    if (perfilId && 'Notification' in window && Notification.permission === 'granted') {
      ensurePushSubscription(perfilId).catch(err => console.error('[push] auto-heal failed:', err))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perfilId])

  // Subscribe (or refresh) push. If an existing subscription was minted with a
  // different VAPID key (e.g. keys rotated), unsubscribe + re-subscribe so the
  // server can sign for it. Otherwise old subs get 403'd forever (dead).
  const ensurePushSubscription = async (perfilId: string, forzar = false): Promise<boolean> => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false
    const reg = await navigator.serviceWorker.ready
    const wantKey = urlBase64ToUint8Array(process.env.NEXT_PUBLIC_PUSHER_APP_KEY!)

    let sub = await reg.pushManager.getSubscription()
    if (sub) {
      const cur = sub.options.applicationServerKey
      const curBytes = cur ? new Uint8Array(cur as ArrayBuffer) : new Uint8Array()
      const sameKey = curBytes.length === wantKey.length && curBytes.every((b, i) => b === wantKey[i])
      if (!sameKey) {
        // Key rotated → existing sub is dead. Drop it and re-subscribe.
        try { await sub.unsubscribe() } catch {}
        sub = null
      }
    }

    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: wantKey,
      })
    }

    // No en cada apertura, pero sí cada 7 días: si el servidor borró la fila y
    // el endpoint no cambió, así se vuelve a registrar sola.
    const marca = `push:${perfilId}:${sub.endpoint}`
    if (!forzar && Date.now() - Number(localStorage.getItem(marca)) < 7 * 86400000) return true

    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sub),
    })
    if (res.ok) localStorage.setItem(marca, String(Date.now()))
    return res.ok
  }

  const activarPush = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return
    const permission = await Notification.requestPermission()
    setPushPermission(permission)
    if (permission !== 'granted' || !yo) return
    await ensurePushSubscription(yo.perfil.id, true)
  }

  function urlBase64ToUint8Array(base64String: string) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
    const raw = atob(base64)
    return Uint8Array.from([...raw].map(c => c.charCodeAt(0)))
  }

  // Per-partido data: inscriptions, teams, invitees — reloaded when switching
  // between open matches via the selector pills.
  const cargarDatosPartido = useCallback(async (partido: Partido, m: MiembroCliente) => {
    const { data: ins } = await supabase
      .from('inscripciones')
      .select('id, player_id, estado, posicion_espera, profiles!player_id(username)')
      .eq('club_id', m.club.id)
      .eq('partido_id', partido.id)
      .order('estado', { ascending: true })
      .order('posicion_espera', { ascending: true, nullsFirst: false })

    setInscripciones((ins as unknown as Inscripcion[]) ?? [])
    setMiInscripcion((ins as unknown as Inscripcion[])?.find(i => i.player_id === m.perfil.id) ?? null)

    // Load teams whenever they exist — a draft is shown as "sugerida".
    {
      const teamsRes = await fetch(`/api/equipos?partido_id=${partido.id}`)
      const teamsData = await teamsRes.json()
      if (teamsData.equipos) {
        const eqs: Equipo[] = teamsData.equipos
        const mine = eqs.find(e => e.jugadores.some(j => j.id === m.perfil.id)) ?? null
        setMisEquipos({ equipos: eqs, miEquipo: mine, partido_id: partido.id })
      } else {
        setMisEquipos(null)
      }
    }

    // Load player's own invitees + all invitees for public waiting list
    const [{ data: invs }, { data: todosInvs }] = await Promise.all([
      supabase
        .from('invitados')
        .select('id, nombre, estado, posicion_espera')
        .eq('club_id', m.club.id)
        .eq('partido_id', partido.id)
        .eq('player_id', m.perfil.id)
        .order('posicion_espera', { ascending: true }),
      supabase
        .from('invitados')
        .select('id, nombre, estado, posicion_espera, player_id, profiles(username)')
        .eq('club_id', m.club.id)
        .eq('partido_id', partido.id)
        .order('posicion_espera', { ascending: true, nullsFirst: false }),
    ])
    setMisInvitados((invs as Invitado[]) ?? [])
    setTodosInvitados((todosInvs as unknown as InvitadoPublico[]) ?? [])
  }, [supabase])

  const cargarDatos = useCallback(async (m: MiembroCliente) => {
    const clubId = m.club.id
    // Refresca rol, veto y foto sin frenar la carga. No se vuelve a llamar a
    // cargarMiembro: un corte de red al volver a la app taparía la pantalla con el error.
    supabase.from('profiles').select('username, role, baneado, avatar_url').eq('id', m.perfil.id).single()
      .then(({ data }) => { if (data) setProfile(data) })

    // Cuántos partidos lleva jugados: es lo que decide el tono del aviso de la
    // foto de perfil. Solo hace falta el número, así que va con `head: true` y
    // no trae filas.
    supabase
      .from('inscripciones')
      .select('id', { count: 'exact', head: true })
      .eq('club_id', clubId)
      .eq('player_id', m.perfil.id)
      .eq('estado', 'confirmado')
      .then(({ count }) => setPartidosJugados(count ?? 0))

    // partidos.fecha is a Colombia date. The UTC date rolls over at 7 PM
    // Colombia — exactly kickoff — which is what made tonight's match vanish
    // from the screen the moment it started.
    const hoy = fechaColombia()

    // Always load last match (for eval CTA + results) in parallel with upcoming match
    const cargarUltimo = async () => {
      const { data: recientes } = await supabase
        .from('partidos')
        .select('id, fecha, dia_semana, hora, evaluaciones_abiertas, foto_url, goles_a, goles_b, resultado, tipo, puntos_blanco, puntos_negro, puntos_morado')
        .eq('club_id', clubId)
        .lte('fecha', hoy)
        .order('fecha', { ascending: false })
        .limit(3)
      // Today's match becomes "the last one" once it's over (kickoff + 1h).
      const ahora = new Date()
      const ultimo = (recientes ?? []).find(p => ahora >= calcularVentanaPartido(p).termina)
      if (ultimo) {
        const [{ data: ins }, { data: bdgs }, { data: evs }] = await Promise.all([
          supabase
            .from('inscripciones')
            .select('id, player_id, estado, posicion_espera, profiles!player_id(username)')
            .eq('club_id', clubId)
            .eq('partido_id', ultimo.id)
            .eq('estado', 'confirmado'),
          supabase
            .from('player_badges')
            .select('badge_id, badge_emoji, badge_nombre, votos, player_id, profiles!player_badges_player_id_fkey(username, avatar_url)')
            .eq('club_id', clubId)
            .eq('partido_id', ultimo.id),
          // Cuánto subió o bajó cada quien con este partido. Existe solo desde
          // que cerraron las votaciones; antes de eso viene vacío y la tarjeta
          // no muestra la sección. Un partido son ~25 filas: sin paginar basta.
          supabase
            .from('rating_events')
            .select('player_id, delta, motivos, profiles!rating_events_player_id_fkey(username)')
            .eq('club_id', clubId)
            .eq('partido_id', ultimo.id),
        ])

        // Color del equipo de cada premiado, para el punto de la tarjeta. Es
        // un solo partido, así que una consulta basta.
        const { data: eqj } = await supabase
          .from('equipo_jugadores')
          .select('player_id, equipos!inner(partido_id, color)')
          .eq('club_id', clubId)
          .eq('equipos.partido_id', ultimo.id)
        const color = new Map<string, string>()
        for (const f of (eqj ?? []) as unknown as { player_id: string; equipos: { color: string | null } | { color: string | null }[] | null }[]) {
          const e = Array.isArray(f.equipos) ? f.equipos[0] : f.equipos
          if (e?.color) color.set(f.player_id, e.color)
        }

        type FilaEvento = {
          player_id: string; delta: number | string; motivos: unknown
          profiles: { username: string } | { username: string }[] | null
        }
        const movimientos: MovimientoPuntaje[] = ((evs ?? []) as unknown as FilaEvento[]).flatMap(e => {
          const perfil = Array.isArray(e.profiles) ? e.profiles[0] : e.profiles
          if (!perfil?.username) return []
          return [{
            player_id: e.player_id,
            username: perfil.username,
            // `delta` es numeric(5,3) y PostgREST lo manda como texto.
            delta: Number(e.delta),
            motivos: Array.isArray(e.motivos) ? (e.motivos as string[]) : [],
          }]
        })

        setUltimoPartido({
          partido: ultimo,
          inscripciones: (ins as unknown as Inscripcion[]) ?? [],
          badges: ((bdgs as unknown as (Badge & { player_id?: string })[]) ?? []).map(b => ({
            ...b, equipo_color: b.player_id ? color.get(b.player_id) ?? null : null,
          })),
          movimientos,
        })
      }
    }

    // Fetch upcoming partidos — multiple inscription windows can overlap
    // (e.g. Monday opens 1 day before, Tuesday 2 days before).
    const { data: proximos } = await supabase
      .from('partidos')
      .select('id, fecha, dia_semana, hora, hora_apertura, dias_antes_apertura, cupos_total, equipos_confirmados, evaluaciones_abiertas, tipo, lugar')
      .eq('club_id', clubId)
      .gte('fecha', hoy)
      .order('fecha', { ascending: true })
      .limit(5)

    const now = new Date()
    // A match stays on screen — list and lineups — until an hour after kickoff.
    // Inscriptions themselves still close at kickoff (enforced server-side).
    const candidatos = (proximos ?? []).filter(p => now < calcularVentanaPartido(p).termina)
    const abiertos = candidatos.filter(p => {
      const v = calcularVentanaPartido(p)
      return now >= v.abreEn && now < v.termina
    })

    if (abiertos.length === 0) {
      setPartidosAbiertos([])
      const siguiente = candidatos[0]
      if (!siguiente) {
        await cargarUltimo()
        setVentana({ abierta: false, partido: null, abreEn: null, msHastaAbre: 0 })
        setLoading(false)
        return
      }
      // Window not yet open — countdown to next opening
      const { abreEn } = calcularVentanaPartido(siguiente)
      abreEnRef.current = abreEn
      cargarUltimo() // fire-and-forget, updates state when done
      setVentana({
        abierta: false,
        partido: null,
        abreEn: null,
        msHastaAbre: abreEn.getTime() - now.getTime(),
        proximoPartido: { dia_semana: siguiente.dia_semana, fecha: siguiente.fecha },
        abreEnDate: abreEn.toISOString(),
      })
      setLoading(false)
      return
    }

    // Window(s) open — keep the previously selected partido if still open
    cargarUltimo() // fire-and-forget
    setPartidosAbiertos(abiertos)
    const partido = abiertos.find(p => p.id === partidoSelIdRef.current) ?? abiertos[0]
    partidoSelIdRef.current = partido.id
    setVentana({ abierta: true, partido, abreEn: null, msHastaAbre: 0 })

    await cargarDatosPartido(partido, m)
    setLoading(false)
  }, [supabase, cargarDatosPartido])

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) { setLoading(false); return }
      // null: ya está redirigiendo (se deja el "cargando" puesto).
      cargarMiembro().then(m => {
        if (!m) return
        setYo(m)
        setProfile(m.perfil)
        cargarDatos(m)
      }).catch(() => setFallo(true))
    })
  }, [supabase, cargarDatos])

  // Countdown timer
  //
  // Corre solo con la app a la vista. Antes era un setInterval de un segundo
  // que no se detenía nunca: con la app en segundo plano seguía re-renderizando
  // la pantalla cada segundo durante días enteros, que es justo cuando hay
  // cuenta regresiva (entre un partido y la apertura del siguiente). Pausado,
  // al volver se recalcula desde el reloj, así que no se pierde precisión.
  useEffect(() => {
    if (!ventana || ventana.abierta || !abreEnRef.current) return
    let interval: ReturnType<typeof setInterval> | null = null

    const tick = () => {
      const ms = (abreEnRef.current?.getTime() ?? 0) - Date.now()
      if (ms <= 0) {
        parar()
        setCountdown('')
        if (yo) cargarDatos(yo)
        return
      }
      const h = Math.floor(ms / 3600000)
      const m = Math.floor((ms % 3600000) / 60000)
      const s = Math.floor((ms % 60000) / 1000)
      setCountdown(`${h}h ${m}m ${s}s`)
    }
    const parar = () => { if (interval) { clearInterval(interval); interval = null } }
    const arrancar = () => { if (!interval) { tick(); interval = setInterval(tick, 1000) } }
    const onVisibility = () => (document.visibilityState === 'visible' ? arrancar() : parar())

    if (document.visibilityState === 'visible') arrancar()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      parar()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [ventana, yo, cargarDatos])

  // Reload at kickoff (sign-up buttons go away) and an hour later (the match
  // leaves the screen) without waiting for the app to be reopened.
  useEffect(() => {
    if (!yo || !ventana?.partido) return
    const { cierra, termina } = calcularVentanaPartido(ventana.partido)
    const ahora = Date.now()
    const siguiente = [cierra.getTime(), termina.getTime()].find(t => t > ahora)
    if (!siguiente) return
    const ms = siguiente - ahora + 1000
    if (ms > 2 ** 31 - 1) return // beyond setTimeout's range; visibility refresh covers it
    const t = setTimeout(() => cargarDatos(yo), ms)
    return () => clearTimeout(t)
  }, [yo, ventana, cargarDatos])

  // Refresh data when the app returns to the foreground — cupos may have
  // changed while backgrounded (someone else signed up or canceled).
  useEffect(() => {
    if (!yo) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') cargarDatos(yo)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [yo, cargarDatos])

  // Switch between simultaneously-open matches (selector pills)
  const seleccionarPartido = (p: Partido) => {
    if (!yo || p.id === ventana?.partido?.id) return
    partidoSelIdRef.current = p.id
    setVentana(prev => (prev ? { ...prev, partido: p } : prev))
    setMensaje(null)
    cargarDatosPartido(p, yo)
  }

  // Signing up is the moment they actually want something — nag first, then let
  // them through either way. Never blocks: install is impossible in some browsers.
  const inscribirse = () => {
    if (!install.isStandalone) { setNagAbierto(true); return }
    ejecutarInscripcion()
  }

  const ejecutarInscripcion = async () => {
    if (!ventana?.partido || !yo) return
    setNagAbierto(false)
    setInscribiendose(true)
    setMensaje(null)
    try {
      const res = await fetch('/api/inscripciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ partido_id: ventana.partido.id }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMensaje({ tipo: 'error', texto: data.error })
        // State may have changed under us (someone else took the spot,
        // or we're already inscribed from another tab) — resync.
        cargarDatos(yo)
      } else {
        const texto = data.estado === 'confirmado'
          ? '¡Estás dentro! Cupo confirmado.'
          : `En lista de espera — posición #${data.posicion_espera}`
        setMensaje({ tipo: 'ok', texto })
        cargarDatos(yo)
      }
    } catch {
      setMensaje({ tipo: 'error', texto: 'Error de conexión. Intenta de nuevo.' })
    }
    setInscribiendose(false)
  }

  const cancelar = async () => {
    if (!ventana?.partido || !yo || !miInscripcion) return
    // Los invitados salen con quien los trajo (ver lib/invitados): avisarlo
    // antes, que es lo que alguien no espera al soltar su cupo.
    const nombres = misInvitados.map(i => i.nombre)
    const aviso = nombres.length
      ? `¿Seguro que quieres liberar tu cupo?\n\nTambién se cancela${nombres.length > 1 ? 'n tus invitados' : ' tu invitado'}: ${nombres.join(', ')}.`
      : '¿Seguro que quieres liberar tu cupo?'
    if (!confirm(aviso)) return
    const res = await fetch('/api/inscripciones', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partido_id: ventana.partido.id }),
    })
    if (res.ok) {
      setMensaje({ tipo: 'ok', texto: nombres.length ? `Cupo liberado. ${nombres.length > 1 ? 'Tus invitados también salieron' : 'Tu invitado también salió'}.` : 'Cupo liberado.' })
      cargarDatos(yo)
    }
  }


  const renderUltimoResultados = () => {
    // Sin foto, sin reconocimientos y sin movimiento de puntaje la tarjeta
    // quedaría vacía. Con cualquiera de las tres hay algo que mostrar.
    if (!ultimoPartido || ultimoPartido.partido.evaluaciones_abiertas ||
        (ultimoPartido.badges.length === 0 && !ultimoPartido.partido.foto_url &&
         ultimoPartido.movimientos.length === 0)) {
      return null
    }
    // From the promo hour on match day the screen is about today's match —
    // last week's photo and badges only get in the way.
    if (esHoraDePartido(ventana?.partido?.fecha, club.settings?.hora_promo_invitados)) {
      return null
    }
    const p = ultimoPartido.partido
    return (
      <div style={{ marginTop: 40 }}>
        <MatchResultCard
          titulo={`ÚLTIMO PARTIDO — ${p.dia_semana.toUpperCase()}`}
          partido={p}
          badges={ultimoPartido.badges}
          movimientos={ultimoPartido.movimientos}
          miId={yo?.perfil.id ?? null}
        />
      </div>
    )
  }

  const confirmados = inscripciones.filter(i => i.estado === 'confirmado')
  const enEspera = inscripciones.filter(i => i.estado === 'espera')
  const cuposTotal = ventana?.partido?.cupos_total ?? 14
  const maxInvitados = parseInt(club.settings?.max_invitados ?? '3', 10) || 3
  const invitadosConfirmados = todosInvitados.filter(i => i.estado === 'confirmado')
  const conInvitados = moduloActivo(club.settings, 'usar_invitados')
  // Con invitados apagados siguen saliendo los ya confirmados (ocupan cupo), no la espera.
  const invitadosVisibles = conInvitados ? todosInvitados : invitadosConfirmados
  const invitadosEspera = invitadosVisibles.filter(i => i.estado === 'espera')
  const totalConfirmados = confirmados.length + invitadosConfirmados.length
  // Sequential position in espera (gaps removed — someone may have been confirmed out of order)
  const miPosicionEspera = miInscripcion?.estado === 'espera'
    ? enEspera.findIndex(i => i.id === miInscripcion.id) + 1
    : null
  const cuposLibres = cuposTotal - totalConfirmados
  // Between kickoff and kickoff + 1h: the list and lineups stay up, but there
  // is nothing left to sign up for, cancel, or invite.
  const enJuego = !!ventana?.partido && Date.now() >= calcularVentanaPartido(ventana.partido).cierra.getTime()

  if (fallo) return <ErrorReintentar />

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div className="mono pulsing" style={{ color: 'var(--text-muted)', fontSize: 13, letterSpacing: '0.1em' }}>
          CARGANDO...
        </div>
      </div>
    )
  }

  if (!yo) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 32 }}>
        <Header club={club} />
        <div style={{ display: 'flex', gap: 12 }}>
          <Link href="/login" className="btn btn-primary">Iniciar sesión</Link>
          <Link href="/registro" className="btn btn-ghost">Registrarse</Link>
        </div>
      </div>
    )
  }

  const nombreBarra = (
    <span className="display" style={{
      fontSize: 24, letterSpacing: '0.08em',
      minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
    }}><NombreClub nombre={club.nombre} /></span>
  )

  return (
    <div style={{ minHeight: '100vh', paddingBottom: 80 }}>
      {/* Nav */}
      <nav style={{ borderBottom: '1px solid var(--border)', padding: '6px 0', position: 'sticky', top: 0, zIndex: 30, background: 'var(--bg)' }}>
        <div className="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          {yo.clubes.length > 1 ? (
            <Link href="/clubes" aria-label="Cambiar de club" style={{ minWidth: 0, minHeight: 44, display: 'flex', alignItems: 'center', color: 'inherit', textDecoration: 'none' }}>
              {nombreBarra}
            </Link>
          ) : nombreBarra}
          {/* Todo lo de la derecha mide 44 px de alto: es el mínimo para el
              pulgar. Antes eran 28 px uno al lado del otro, y "Salir" quedaba
              pegado al avatar (ahora vive en Mi perfil). La campana va sin
              texto para que el nombre del club no se corte a "M". */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            {(profile?.role === 'admin' || profile?.role === 'superadmin') && (
              <Link href="/admin" className="mono" style={{ fontSize: 12, color: 'var(--accent)', letterSpacing: '0.08em', textDecoration: 'none', minHeight: 44, padding: '0 8px', display: 'flex', alignItems: 'center' }}>
                ADMIN
              </Link>
            )}
            {pushPermission !== 'granted' && pushPermission !== null && 'PushManager' in window && (
              <button onClick={activarPush} aria-label="Activar notificaciones" title="Activar notificaciones" style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: '1px solid var(--warn-line)', borderRadius: 22, fontSize: 18, cursor: 'pointer', padding: 0 }}>
                🔔
              </button>
            )}
            {/* Profile avatar + username → /perfil */}
            <Link href="/perfil" aria-label="Mi perfil" style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none', minHeight: 44, minWidth: 44, justifyContent: 'center' }}>
              {/* Era una tercera copia a mano del avatar, con su propio
                  respaldo por inicial y sin manejo de error. Se usa el
                  componente, que ya pinta el dorsal y aguanta una foto rota. */}
              <PlayerAvatar url={profile?.avatar_url ?? null} username={profile?.username ?? ''} size={34} />
              <span className="mono nav-hide-sm" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{profile?.username}</span>
            </Link>
          </div>
        </div>
      </nav>

      {/* Install CTA lives in its own band so the nav stays a single tight row. */}
      <InstallBanner state={install} />

      {/* Install push — full-screen once per session, plus a nag before signing up. */}
      <InstallInterstitial state={install} />
      <InstallNagModal
        open={nagAbierto}
        state={install}
        onContinue={ejecutarInscripcion}
        onCancel={() => setNagAbierto(false)}
      />

      <div className="container" style={{ paddingTop: 24 }}>
        {/* Molesta hasta que suba la foto. No se puede cerrar: quien lo cierra
            una vez no lo vuelve a ver y nunca la sube. */}
        <AvisoFoto tieneFoto={Boolean(profile?.avatar_url)} partidosJugados={partidosJugados} />
        <BannerWrapped />

        {/* El "MBA / FC" de 64 px que iba acá ocupaba 250 px de la primera
            pantalla y repetía el nombre de la barra. Sin él, el partido y tu
            estado entran sin desplazar. */}
        <div style={{ height: 8 }} />

        {/* Admins land here — ask "¿Se jugó?" where they'll actually see it. */}
        {(profile?.role === 'admin' || profile?.role === 'superadmin') && (
          <CierrePartidoCard onDone={() => cargarDatos(yo)} />
        )}

        {/* Estado ventana */}
        {!ventana?.abierta ? (
          <>
            <div className="card fade-in" style={{ textAlign: 'center', padding: '48px 24px' }}>
              <div className="mono" style={{ fontSize: 12, letterSpacing: '0.15em', color: 'var(--text-muted)', marginBottom: 16 }}>
                INSCRIPCIONES CERRADAS
              </div>
              {ventana?.proximoPartido && ventana?.abreEnDate ? (() => {
                const abre = new Date(ventana.abreEnDate)
                const diaApertura = abre.toLocaleDateString('es-CO', { weekday: 'long' })
                const fechaApertura = abre.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })
                const horaApertura = abre.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
                const diaPartido = ventana.proximoPartido.dia_semana
                const fechaPartido = new Date(ventana.proximoPartido.fecha + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })
                return (
                  <p style={{ color: 'var(--text-muted)', fontSize: 15, lineHeight: 1.6, marginBottom: 8 }}>
                    Las inscripciones abren el{' '}
                    <strong style={{ color: 'var(--text)' }}>{diaApertura} {fechaApertura} a las {horaApertura}</strong>
                    {' '}para el partido del{' '}
                    <strong style={{ color: 'var(--text)' }}>{diaPartido} {fechaPartido}</strong>.
                  </p>
                )
              })() : (
                <p style={{ color: 'var(--text-muted)', fontSize: 15, lineHeight: 1.6, marginBottom: 8 }}>
                  Las inscripciones abren unos días antes de cada partido. Te avisaremos cuando estén disponibles.
                </p>
              )}
              {countdown && (
                <div className="display" style={{ fontSize: 36, color: 'var(--primary)', marginTop: 24, fontFamily: 'var(--font-ui)' }}>
                  {countdown}
                </div>
              )}
            </div>

            {renderUltimoResultados()}
          </>
        ) : (
          <div className="fade-in">
            {/* Selector: multiple inscription windows open at once */}
            {partidosAbiertos.length >= 2 && (
              <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
                {partidosAbiertos.map(p => {
                  const sel = p.id === ventana.partido?.id
                  const esMiniP = p.tipo === 'minitorneo'
                  return (
                    <button
                      key={p.id}
                      onClick={() => seleccionarPartido(p)}
                      className="btn btn-ghost mono"
                      style={{
                        fontSize: 12, padding: '8px 16px', letterSpacing: '0.06em',
                        borderColor: sel ? (esMiniP ? 'var(--mini-line)' : 'var(--primary)') : undefined,
                        color: sel ? (esMiniP ? 'var(--mini)' : 'var(--primary)') : 'var(--text-muted)',
                      }}
                    >
                      {esMiniP && '🏆 '}
                      {p.dia_semana.slice(0, 3).toUpperCase()} {new Date(p.fecha + 'T12:00:00').getDate()}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Partido info */}
            <div style={{ marginBottom: 24 }}>
              {ventana.partido?.tipo === 'minitorneo' ? (
                <>
                  <div className="mono" style={{ fontSize: 12, letterSpacing: '0.15em', color: 'var(--mini)', marginBottom: 8 }}>
                    PRÓXIMO EVENTO
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 48, lineHeight: 1 }}>🏆</span>
                    <h2 className="display" style={{ fontSize: 46, lineHeight: 1, color: 'var(--mini)' }}>
                      MINITORNEO
                    </h2>
                  </div>
                  <div className="mono" style={{ fontSize: 14, color: 'var(--text-muted)', marginTop: 10 }}>
                    {ventana.partido?.dia_semana}{ventana.partido?.fecha
                      ? ` · ${new Date(ventana.partido.fecha + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}`
                      : ''}{formatHora12(ventana.partido?.hora) && ` · ${formatHora12(ventana.partido?.hora)}`}
                  </div>
                </>
              ) : (
                <>
                  <div className="mono" style={{ fontSize: 12, letterSpacing: '0.15em', color: enJuego ? 'var(--primary)' : 'var(--text-muted)', marginBottom: 8 }}>
                    {enJuego ? '🟢 EN JUEGO' : 'PRÓXIMO PARTIDO'}
                  </div>
                  {/* Día arriba, fecha y hora en una línea abajo: al lado del
                      día la hora se partía en dos ("7:00 / PM"). */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <h2 className="display" style={{ fontSize: 52, lineHeight: 1 }}>
                      {ventana.partido?.dia_semana?.toUpperCase()}
                    </h2>
                    <span className="mono" style={{ fontSize: 16, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {ventana.partido?.fecha
                        ? new Date(ventana.partido.fecha + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })
                        : ''}{formatHora12(ventana.partido?.hora) && ` · ${formatHora12(ventana.partido?.hora)}`}
                    </span>
                  </div>
                </>
              )}
              {ventana.partido?.lugar && (
                <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 8 }}>
                  📍 {ventana.partido.lugar}
                </div>
              )}
            </div>

            {/* Barra de cupos. Tocarla baja a la lista de quiénes van: es lo
                primero que uno quiere saber al ver "13/14". */}
            <div
              className="card"
              role="button"
              tabIndex={0}
              aria-label="Ver la lista de jugadores del partido"
              onClick={() => document.getElementById('lista-jugadores')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.getElementById('lista-jugadores')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) } }}
              style={{ marginBottom: 24, cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <span className="mono" style={{ fontSize: 12, letterSpacing: '0.08em', color: 'var(--text-muted)' }}>CUPOS</span>
                <span className="mono" style={{ fontSize: 13 }}>
                  <strong style={{ color: totalConfirmados >= cuposTotal ? 'var(--red)' : 'var(--primary)' }}>{totalConfirmados}</strong>
                  <span style={{ color: 'var(--text-dim)' }}>/{cuposTotal}</span>
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cuposTotal}, 1fr)`, gap: 4 }}>
                {Array.from({ length: cuposTotal }, (_, i) => (
                  <div key={i} style={{
                    height: 8, borderRadius: 6,
                    background: i < totalConfirmados ? 'var(--primary)' : 'var(--border)'
                  }} />
                ))}
              </div>
              <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, marginTop: 12, letterSpacing: '0.05em' }}>
                <span style={{ color: 'var(--amber)' }}>{enEspera.length > 0 ? `${enEspera.length} en lista de espera` : ''}</span>
                {inscripciones.length > 0 && <span style={{ color: 'var(--text-muted)' }}>Ver quiénes van ↓</span>}
              </div>
            </div>

            {/* Mensaje */}
            {mensaje && (
              <div style={{
                padding: '12px 16px', borderRadius: 10, marginBottom: 20,
                background: mensaje.tipo === 'ok' ? 'var(--pos-soft)' : 'var(--neg-soft)',
                border: `1px solid ${mensaje.tipo === 'ok' ? 'var(--pos-line)' : 'var(--neg-line)'}`,
                color: mensaje.tipo === 'ok' ? 'var(--pos)' : 'var(--red)',
                fontFamily: 'var(--font-ui)', fontSize: 13
              }}>
                {mensaje.texto}
              </div>
            )}

            {/* Acción del usuario */}
            {profile?.baneado ? (
              <div className="card" style={{ borderColor: 'var(--neg-deep)', textAlign: 'center', padding: '24px' }}>
                <span className="badge badge-red" style={{ marginBottom: 8 }}>SUSPENDIDO</span>
                <p className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 8 }}>
                  Contacta al admin para regularizar tu situación.
                </p>
              </div>
            ) : miInscripcion ? (
              <div className="card" style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                borderColor: miInscripcion.estado === 'confirmado' ? 'var(--pos-line)' : 'var(--warn-line)'
              }}>
                <div>
                  <span className={`badge ${miInscripcion.estado === 'confirmado' ? 'badge-green' : 'badge-amber'}`}>
                    {miInscripcion.estado === 'confirmado' ? '✓ CONFIRMADO' : `ESPERA #${miPosicionEspera}`}
                  </span>
                  <p className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
                    {miInscripcion.estado === 'confirmado'
                      ? 'Estás dentro. Nos vemos en la cancha.'
                      : 'Te notificamos por email si entra un cupo.'}
                  </p>
                </div>
                {!enJuego && (
                  <button onClick={cancelar} className="btn btn-danger" style={{ flexShrink: 0 }}>
                    Cancelar
                  </button>
                )}
              </div>
            ) : enJuego ? null : (
              <button onClick={inscribirse} disabled={inscribiendose} className="btn btn-primary" style={{ width: '100%', padding: '16px', fontSize: 14 }}>
                {inscribiendose ? 'Inscribiendo...' : cuposLibres > 0 ? 'Inscribirse al partido' : 'Entrar a lista de espera'}
              </button>
            )}

            {/* Mis invitados */}
            {conInvitados && !enJuego && miInscripcion && ventana?.partido && (
              <MisInvitados
                partidoId={ventana.partido.id}
                misInvitados={misInvitados}
                invitadosEspera={invitadosEspera}
                maxInvitados={maxInvitados}
                horaPromo={club.settings?.hora_promo_invitados ?? '2:00 PM'}
                onChanged={() => cargarDatos(yo)}
              />
            )}

            {/* Teams display when confirmed */}
            {misEquipos && (() => {
              const myUsername = profile?.username ?? ''
              // Teams exist but the admin hasn't locked them in yet.
              const esBorrador = !ventana?.partido?.equipos_confirmados
              const colorAccent = (eq: Equipo) => eq.nombre === 'A' ? 'var(--primary)' : 'var(--amber)'
              const colorBorder = (eq: Equipo) => eq.nombre === 'A' ? 'var(--primary-line)' : 'var(--warn-line)'
              const colorBg = (eq: Equipo) => eq.nombre === 'A' ? '#0a1f0a' : '#1a0e00'

              const getMyRole = (eq: Equipo): { label: string; sub?: string; color: string } => {
                if (eq.portero_fijo && eq.portero_fijo_id === myUsername) {
                  return { label: '🧤 Portero titular', sub: 'no rota', color: 'var(--portero)' }
                }
                const bancaIdx = (eq.rotacion_banca ?? []).indexOf(myUsername)
                if (bancaIdx >= 0) {
                  return {
                    label: bancaIdx === 0 ? '🔄 Empieza en banca' : `🔄 Banca — turno #${bancaIdx + 1}`,
                    sub: bancaIdx === 0 ? 'primer turno de entrada' : undefined,
                    color: 'var(--amber)',
                  }
                }
                const porteroIdx = (eq.rotacion_portero ?? []).indexOf(myUsername)
                if (porteroIdx >= 0) {
                  return {
                    label: porteroIdx === 0 ? '🧤 Primer portero' : `🧤 Portero — turno #${porteroIdx + 1}`,
                    sub: porteroIdx === 0 ? 'primer turno en arco' : undefined,
                    color: 'var(--portero)',
                  }
                }
                return { label: '⚽ Titular', sub: 'empieza en cancha', color: colorAccent(eq) }
              }

              return (
                <div style={{ marginTop: 40 }}>
                  {esBorrador ? (
                    <>
                      <div className="mono" style={{ fontSize: 12, letterSpacing: '0.15em', color: 'var(--amber)', marginBottom: 6 }}>
                        🧩 ALINEACIÓN SUGERIDA
                      </div>
                      <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 16, lineHeight: 1.6 }}>
                        Todavía no es definitiva — el admin la revisa y confirma.
                      </div>
                    </>
                  ) : (
                    <div className="mono" style={{ fontSize: 12, letterSpacing: '0.15em', color: 'var(--primary)', marginBottom: 20 }}>
                      ⚽ EQUIPOS CONFIRMADOS
                    </div>
                  )}

                  {misEquipos.equipos.map(eq => {
                    const isMyTeam = eq.jugadores.some(j => j.id === yo.perfil.id)
                    const myRole = isMyTeam ? getMyRole(eq) : null
                    const accent = colorAccent(eq)
                    const border = colorBorder(eq)
                    const bg = colorBg(eq)

                    return (
                      <div key={eq.id} style={{ marginBottom: 24, border: `1px solid ${isMyTeam ? border : 'var(--border)'}`, borderRadius: 6, overflow: 'hidden' }}>
                        {/* Team header */}
                        <div style={{ background: isMyTeam ? bg : 'var(--bg-card)', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `1px solid ${isMyTeam ? border : 'var(--border)'}` }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="mono" style={{ fontSize: 13, fontWeight: 700, color: accent, letterSpacing: '0.05em' }}>
                              EQUIPO {eq.nombre}
                            </span>
                            <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', background: 'var(--bg)', padding: '2px 8px', borderRadius: 10, border: '1px solid var(--border)' }}>
                              {colorLabel(eq.color)}
                            </span>
                          </div>
                          {isMyTeam && (
                            <span className="mono" style={{ fontSize: 12, color: accent, letterSpacing: '0.1em' }}>TU EQUIPO</span>
                          )}
                        </div>

                        {/* My role banner */}
                        {myRole && (
                          <div style={{ background: bg, borderBottom: `1px solid ${border}`, padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="mono" style={{ fontSize: 13, color: myRole.color, fontWeight: 600 }}>{myRole.label}</span>
                            {myRole.sub && <span className="mono" style={{ fontSize: 12, color: 'var(--text-dim)' }}>— {myRole.sub}</span>}
                          </div>
                        )}

                        {/* Goalkeeper info */}
                        {eq.portero_fijo && eq.portero_fijo_id && (
                          <div style={{ padding: '8px 16px', background: '#0d0d1a', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="mono" style={{ fontSize: 12, color: 'var(--portero)', letterSpacing: '0.1em' }}>🧤 PORTERO FIJO</span>
                            <span className="mono" style={{ fontSize: 12, color: 'var(--text)' }}>{eq.portero_fijo_id}</span>
                            <span className="mono" style={{ fontSize: 12, color: 'var(--text-dim)' }}>— no rota</span>
                          </div>
                        )}

                        {/* Players list */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 1, background: 'var(--bg)' }}>
                          {eq.jugadores.map(j => {
                            const isMe = j.id === yo.perfil.id
                            const isPorteroFijo = eq.portero_fijo && eq.portero_fijo_id === j.username
                            return (
                              <div key={j.id} style={{
                                display: 'flex', alignItems: 'center', gap: 12,
                                padding: '9px 16px', background: isMe ? bg : 'transparent',
                                minHeight: 44,
                              }}>
                                <PlayerAvatar url={j.avatar_url} username={j.username} size={28} borderColor={isMe ? border : 'var(--border)'} />
                                <span style={{ fontSize: 14, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: isMe ? 'var(--text)' : 'var(--text-muted)' }}>{j.username}</span>
                                {isPorteroFijo && <span style={{ fontSize: 13 }}>🧤</span>}
                                {isMe && <span className="mono" style={{ fontSize: 12, color: accent, letterSpacing: '0.1em' }}>TÚ</span>}
                              </div>
                            )
                          })}
                        </div>

                        {/* Rotations */}
                        {((eq.rotacion_banca ?? []).length > 0 || (eq.rotacion_portero ?? []).length > 0) && (
                          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', background: 'var(--bg-card)', display: 'flex', gap: 24, flexWrap: 'wrap' }}>
                            {(eq.rotacion_banca ?? []).length > 0 && (
                              <div>
                                <div className="mono" style={{ fontSize: 12, letterSpacing: '0.1em', color: 'var(--text-dim)', marginBottom: 6 }}>ROTACIÓN BANCA</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                                  {(eq.rotacion_banca ?? []).map((u, i) => (
                                    <div key={u} className="mono" style={{ fontSize: 12, display: 'flex', gap: 8, alignItems: 'center' }}>
                                      <span style={{ color: 'var(--text-dim)', width: 14, textAlign: 'right' }}>{i + 1}.</span>
                                      <span style={{ color: u === myUsername ? accent : 'var(--text-muted)', fontWeight: u === myUsername ? 700 : 400 }}>{u}</span>
                                      {i === 0 && <span style={{ fontSize: 12, color: 'var(--amber)' }}>← empieza</span>}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                            {!eq.portero_fijo && (eq.rotacion_portero ?? []).length > 0 && (
                              <div>
                                <div className="mono" style={{ fontSize: 12, letterSpacing: '0.1em', color: 'var(--text-dim)', marginBottom: 6 }}>ROTACIÓN PORTERO</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                                  {(eq.rotacion_portero ?? []).map((u, i) => (
                                    <div key={u} className="mono" style={{ fontSize: 12, display: 'flex', gap: 8, alignItems: 'center' }}>
                                      <span style={{ color: 'var(--text-dim)', width: 14, textAlign: 'right' }}>{i + 1}.</span>
                                      <span style={{ color: u === myUsername ? 'var(--portero)' : 'var(--text-muted)', fontWeight: u === myUsername ? 700 : 400 }}>{u}</span>
                                      {i === 0 && <span style={{ fontSize: 12, color: 'var(--portero)' }}>← primer portero</span>}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}

                  {!misEquipos.miEquipo && (
                    <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>No estás asignado a ningún equipo.</div>
                  )}

                  {moduloActivo(club.settings, 'usar_votos_alineacion') && esBorrador && miInscripcion?.estado === 'confirmado' && ventana?.partido && (
                    <AlineacionVoto partidoId={ventana.partido.id} />
                  )}
                </div>
              )
            })()}

            {/* Evaluation CTA */}
            {moduloActivo(club.settings, 'usar_votacion') && ventana?.partido?.evaluaciones_abiertas && ventana?.partido?.equipos_confirmados && miInscripcion?.estado === 'confirmado' && (
              <div style={{ marginTop: 32 }}>
                <EvaluationCTA
                  partidoId={ventana.partido.id}
                  title="Evalúa a tus compañeros"
                  subtitle="Anónimo · Solo toma 2 minutos · Reconoce a tus compañeros"
                />
              </div>
            )}


            {/* Lista de jugadores */}
            {inscripciones.length > 0 && (
              // scrollMarginTop: que la barra fija de arriba no tape el título.
              <div id="lista-jugadores" style={{ marginTop: 40, scrollMarginTop: 72 }}>
                <div className="mono" style={{ fontSize: 12, letterSpacing: '0.15em', color: 'var(--text-muted)', marginBottom: 8 }}>
                  JUGADORES — {totalConfirmados} CONFIRMADOS
                </div>
                {/* La frase estaba sola y era justo lo que nadie entendía:
                    "sube si ganas" no dice cuánto, ni por qué el número se
                    movió distinto que el del vecino. Ahora lleva a /puntaje,
                    donde están las reglas y el simulador. */}
                {moduloActivo(club.settings, 'usar_rating') && (
                <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 16, lineHeight: 1.6 }}>
                  ⭐ Tu puntaje se gana en la cancha: sube si juegas y ganas, baja si faltas o pierdes.{' '}
                  <Link href="/puntaje" style={{ color: 'var(--primary)', textDecoration: 'none', whiteSpace: 'nowrap' }}>
                    Ver las reglas y simular →
                  </Link>
                </div>
                )}
                {/* Dos columnas: catorce nombres en una sola eran 14 filas de
                    desplazamiento. Los usuarios son cortos y caben. */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 4 }}>
                  {confirmados.map((ins, idx) => (
                    <div key={ins.id} style={{
                      display: 'flex', alignItems: 'center', gap: 8, minWidth: 0,
                      padding: '10px 12px', background: 'var(--bg-card)', borderRadius: 10,
                      border: ins.player_id === yo.perfil.id ? '1px solid var(--primary-line)' : '1px solid transparent'
                    }}>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', width: 18, flexShrink: 0 }}>{idx + 1}</span>
                      <span style={{ fontSize: 15, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ins.profiles.username}</span>
                      {ins.player_id === yo.perfil.id && (
                        <span className="mono" style={{ fontSize: 12, color: 'var(--primary)', letterSpacing: '0.1em', flexShrink: 0 }}>TÚ</span>
                      )}
                    </div>
                  ))}
                </div>

                {enEspera.length > 0 && (
                  <>
                    <div className="mono" style={{ fontSize: 12, letterSpacing: '0.15em', color: 'var(--text-muted)', margin: '24px 0 12px' }}>
                      EN ESPERA
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 4 }}>
                      {enEspera.map((ins, idx) => (
                        <div key={ins.id} style={{
                          display: 'flex', alignItems: 'center', gap: 8, minWidth: 0,
                          padding: '10px 12px', background: 'var(--bg-card)', borderRadius: 10,
                          border: ins.player_id === yo.perfil.id ? '1px solid var(--warn-line)' : '1px solid transparent',
                          opacity: 0.7
                        }}>
                          <span className="mono" style={{ fontSize: 12, color: 'var(--amber)', width: 22, flexShrink: 0 }}>#{idx + 1}</span>
                          <span style={{ fontSize: 15, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ins.profiles.username}</span>
                          {ins.player_id === yo.perfil.id && (
                            <span className="mono" style={{ fontSize: 12, color: 'var(--amber)', letterSpacing: '0.1em', flexShrink: 0 }}>TÚ</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* Invitados waiting list — visible to everyone */}
                {invitadosVisibles.length > 0 && (
                  <>
                    <div className="mono" style={{ fontSize: 12, letterSpacing: '0.15em', color: 'var(--text-muted)', margin: '24px 0 12px' }}>
                      {conInvitados ? `LISTA DE ESPERA — INVITADOS (${invitadosEspera.length})` : 'INVITADOS'}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {invitadosVisibles.map((inv) => (
                        <div key={inv.id} style={{
                          display: 'flex', alignItems: 'center', gap: 12,
                          padding: '10px 16px', background: 'var(--bg-card)', borderRadius: 10,
                          border: inv.estado === 'confirmado' ? '1px solid var(--pos-line)' : '1px solid transparent',
                          opacity: inv.estado === 'espera' ? 0.7 : 1,
                        }}>
                          <span className="mono" style={{
                            fontSize: 12, width: 20,
                            color: inv.estado === 'confirmado' ? 'var(--pos)' : 'var(--amber)',
                          }}>
                            {inv.estado === 'confirmado' ? '✓' : `#${invitadosEspera.findIndex(i => i.id === inv.id) + 1}`}
                          </span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ fontSize: 15 }}>{inv.nombre}</span>
                            <span className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginLeft: 8 }}>
                              inv. de {inv.profiles.username}
                            </span>
                          </div>
                          <span className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', letterSpacing: '0.08em', flexShrink: 0 }}>INVITADO</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Last match winner + badges — visible to all players while next window is open */}
            {renderUltimoResultados()}
          </div>
        )}

        {/* Evaluation CTA — last match, always visible regardless of inscription state */}
        {moduloActivo(club.settings, 'usar_votacion') && ultimoPartido?.partido?.evaluaciones_abiertas &&
          ultimoPartido.inscripciones.some(i => i.player_id === yo.perfil.id) && (
          <div style={{ marginTop: 32 }} className="fade-in">
            <EvaluationCTA
              partidoId={ultimoPartido.partido.id}
              title="Evalúa el último partido"
              subtitle={`${ultimoPartido.partido.dia_semana} · Anónimo · Solo toma 2 minutos`}
            />
          </div>
        )}
      </div>

      {/* Pie: historial + versión.
          El historial va aquí y no dentro del bloque del último partido, que
          es donde estaba: ese bloque no se pinta si no hay partido reciente
          con foto o reconocimientos, ni el día del partido pasada la hora
          promo, así que en esos días la pantalla era inalcanzable. El pie se
          pinta siempre. */}
      <div style={{ textAlign: 'center', padding: '32px 0 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <Link href="/historial" className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.08em', textDecoration: 'none' }}>
          📋 VER HISTORIAL →
        </Link>
        <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.08em', opacity: 0.5 }}>
          v{process.env.NEXT_PUBLIC_APP_VERSION}
        </span>
      </div>

    </div>
  )
}

/** "MBA FC" con la última palabra en el color del club. */
function NombreClub({ nombre }: { nombre: string }) {
  const partes = nombre.trim().split(/\s+/)
  if (partes.length < 2) return <>{nombre}</>
  const ultima = partes.pop()
  return <>{partes.join(' ')} <span style={{ color: 'var(--primary)' }}>{ultima}</span></>
}

function Header({ club }: { club?: import('@/hooks/useClub').ClubInfo }) {
  const nombre = club?.nombre ?? 'MBA FC'
  const lines = nombre.split(' ')
  return (
    <div>
      <div className="display" style={{ fontSize: 64, lineHeight: 0.9, letterSpacing: '0.03em' }}>
        {lines.map((line, i) => (
          <span key={i}>
            {i === 1 ? <span style={{ color: 'var(--primary)' }}>{line}</span> : line}
            {i < lines.length - 1 && <br />}
          </span>
        ))}
      </div>
    </div>
  )
}
