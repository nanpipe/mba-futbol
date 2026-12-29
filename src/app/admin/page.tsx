'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { cargarMiembro } from '@/lib/miembroCliente'
import { ErrorReintentar } from '@/components/ErrorReintentar'
import { ErrorAlert } from '@/components/ErrorAlert'
import Link from 'next/link'
import { useClub } from '@/hooks/useClub'
import { formatHora12 } from '@/lib/hora'
import { moduloActivo } from '@/lib/modulos'
import { TabPartidos } from '@/components/admin/tabs/TabPartidos'
import { TabEquipos } from '@/components/admin/tabs/TabEquipos'
import { TabJugadores } from '@/components/admin/tabs/TabJugadores'
import { TabLog } from '@/components/admin/tabs/TabLog'
import { TabHistorial } from '@/components/admin/tabs/TabHistorial'
import { TabNotifs } from '@/components/admin/tabs/TabNotifs'
import { TabAjustes } from '@/components/admin/tabs/TabAjustes'
import { TabFondo } from '@/components/admin/tabs/TabFondo'
import { CierrePartidoCard } from '@/components/admin/CierrePartidoCard'
import type { Player, Partido, AdminAction } from '@/types/admin'
import { fechaColombia } from '@/lib/promoHora'
import { CuadroIcono, Icono, type NombreIcono } from '@/components/Icono'
import { Aviso } from '@/components/Aviso'

type Tab = 'partidos' | 'equipos' | 'jugadores' | 'log' | 'historial' | 'notifs' | 'ajustes' | 'fondo'

/** El menú de abajo. "Club" es una lista que lleva a lo que no es del día a día. */
const SECCIONES: { id: Tab | 'club'; texto: string; icono: NombreIcono }[] = [
  { id: 'partidos',  texto: 'Partido',   icono: 'cancha' },
  { id: 'equipos',   texto: 'Equipos',   icono: 'camiseta' },
  { id: 'jugadores', texto: 'Jugadores', icono: 'personas' },
  { id: 'club',      texto: 'Club',      icono: 'escudo' },
]

const DEL_CLUB: { id: Tab; texto: string; detalle: string; icono: NombreIcono }[] = [
  { id: 'fondo',     texto: 'Fondo',            detalle: 'Lo que entra y lo que se gasta', icono: 'fondo' },
  { id: 'notifs',    texto: 'Mandar un aviso',  detalle: 'A todos, a un partido o a una persona', icono: 'campana' },
  { id: 'historial', texto: 'Partidos jugados', detalle: 'Corregir marcador, foto, equipos y votos', icono: 'trofeo' },
  { id: 'ajustes',   texto: 'Configuración',    detalle: 'Reglas, colores, funciones y lugares', icono: 'ajustes' },
  { id: 'log',       texto: 'Actividad',        detalle: 'Quién hizo qué y cuándo', icono: 'actividad' },
]

export default function AdminPage() {
  const supabase = createClient()
  const [tab, setTab] = useState<Tab | 'club'>('partidos')
  const [partidoInicial, setPartidoInicial] = useState<string | null>(null)
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)
  const club = useClub()
  const [loading, setLoading] = useState(true)
  const [fallo, setFallo] = useState(false)
  const [players, setPlayers] = useState<Player[]>([])
  const [playerIdsWithPush, setPlayerIdsWithPush] = useState<Set<string>>(new Set())
  const [partidos, setPartidos] = useState<Partido[]>([])
  const [mensaje, setMensaje] = useState('')
  const [sinGuardar, setSinGuardar] = useState(false)
  const usarUniforme = moduloActivo(club.settings, 'usar_uniforme')
  const conVotacion = moduloActivo(club.settings, 'usar_votacion')
  const conFondo = moduloActivo(club.settings, 'usar_fondo')
  const [errorJugadores, setErrorJugadores] = useState('')
  // Se llena antes del primer cargarDatos; los tabs solo se pintan después.
  const clubIdRef = useRef('')

  const cargarDatos = useCallback(async () => {
    const [jugadores, pushRes, { data: pts }] = await Promise.all([
      // El correo y la IP ya no son legibles desde el navegador.
      fetch('/api/admin?accion=jugadores')
        .then(r => r.json())
        .catch(() => null),
      fetch('/api/admin?accion=push_subs'),
      supabase
        .from('partidos')
        .select('*, inscripciones(estado), invitados(estado)')
        .eq('club_id', clubIdRef.current)
        .gte('fecha', fechaColombia())
        .order('fecha', { ascending: true })
        .limit(8),
    ])
    if (jugadores?.ok) {
      setPlayers(jugadores.jugadores as Player[])
      setErrorJugadores('')
    } else {
      setErrorJugadores(jugadores?.error ?? 'No se pudieron cargar los jugadores. Recarga la página.')
    }
    if (pushRes.ok) {
      const pushJson = await pushRes.json()
      setPlayerIdsWithPush(new Set<string>(pushJson.player_ids ?? []))
    }
    setPartidos((pts ?? []) as Partido[])
  }, [supabase])

  useEffect(() => {
    cargarMiembro().then(async m => {
      if (!m) return
      clubIdRef.current = m.club.id
      const role = m.perfil.role
      if (role !== 'admin' && role !== 'superadmin') { window.location.href = '/'; return }
      setIsSuperAdmin(role === 'superadmin')
      setAuthed(true)
      // El botón "Armar los equipos" del inicio llega directo a ese partido.
      const q = new URLSearchParams(window.location.search)
      if (q.get('tab') === 'equipos') { setTab('equipos'); setPartidoInicial(q.get('partido')); window.history.replaceState(null, '', '/admin') }
      await cargarDatos()
      setLoading(false)
    }).catch(() => setFallo(true))
  }, [cargarDatos])

  const [deshacer, setDeshacer] = useState<{ accion: string; extra: Record<string, string | boolean> } | null>(null)
  const [vuelta, setVuelta] = useState(0)
  const flash = useCallback((m: string) => { setMensaje(m); setDeshacer(null) }, [])

  const accionAdmin: AdminAction = useCallback(async (accion, extra, deshacer) => {
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion, ...extra }),
    }).catch(() => null)
    if (!res) { flash('Error: sin conexión. Intenta de nuevo.'); return false }
    const data = await res.json().catch(() => ({ error: 'el servidor no respondió bien' }))
    if (res.ok) {
      flash(data.mensaje ?? 'Hecho.')
      setDeshacer(deshacer && data.deshacer ? deshacer : null)
      await cargarDatos()
    } else {
      flash(`Error: ${data.error}`)
    }
    return res.ok
  }, [flash, cargarDatos])

  if (fallo) return <ErrorReintentar />

  if (authed === null || loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div className="mono pulsing" style={{ color: 'var(--text-muted)', fontSize: 13, }}>Cargando...</div>
      </div>
    )
  }

  const pendientes = players.filter(p => !p.aprobado && !p.baneado && p.role !== 'admin')

  const deClub = DEL_CLUB.find(s => s.id === tab)
  const titulo = deClub?.texto ?? SECCIONES.find(s => s.id === tab)?.texto ?? 'Panel'
  const ir = (a: Tab | 'club') => {
    if (a !== tab && sinGuardar && !confirm('Moviste los equipos y no los has guardado. ¿Salir y perder los cambios?')) return
    setSinGuardar(false); setPartidoInicial(null); setTab(a); window.scrollTo(0, 0)
  }
  const proximo = partidos[0]

  return (
    <div style={{ minHeight: '100vh' }}>
      <nav style={{ borderBottom: '1px solid var(--border)', padding: '6px 0', position: 'sticky', top: 0, zIndex: 30, background: 'var(--bg)' }}>
        <div className="container" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 48 }}>
          {deClub && (
            <button onClick={() => ir('club')} aria-label="Volver a Club" style={{ width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: 22, background: 'var(--bg-card)', color: 'var(--text)', fontSize: 20, cursor: 'pointer' }}>←</button>
          )}
          <h1 key={titulo} className="display entra-der" style={{ flex: 1, minWidth: 0, fontSize: deClub ? 20 : 24, lineHeight: 1.1 }}>{titulo}</h1>
          <Link href="/" onClick={e => { if (sinGuardar && !confirm('Moviste los equipos y no los has guardado. ¿Salir y perder los cambios?')) e.preventDefault() }} className="btn btn-ghost" style={{ padding: '0 16px', color: 'var(--text)' }}><Icono n="casa" size={20} />Inicio</Link>
        </div>
      </nav>

      <div className="container" style={{ paddingTop: 24 }}>
        <Aviso texto={mensaje} error={mensaje.startsWith('Error')} onCerrar={() => flash('')}
          onDeshacer={deshacer ? async () => { if (await accionAdmin(deshacer.accion, deshacer.extra)) setVuelta(v => v + 1) } : undefined} />
        {errorJugadores && (
          <div style={{ marginBottom: 24 }}><ErrorAlert message={errorJugadores} /></div>
        )}

        {/* Marcador, foto y "¿se jugó?": lo primero en Partido. */}
        {tab === 'partidos' && (
          <>
            <CierrePartidoCard onDone={cargarDatos} />
            {pendientes.length > 0 && (
              <button className="fila" onClick={() => ir('jugadores')} style={{ fontWeight: 600, marginBottom: 24 }}>
                <CuadroIcono n="personas" />
                <span style={{ flex: 1 }}>{pendientes.length === 1 ? '1 persona quiere entrar' : `${pendientes.length} personas quieren entrar`}</span>
                <span style={{ color: 'var(--primary)' }}>Ver →</span>
              </button>
            )}
            {proximo && <Etapas partido={proximo} conVotacion={conVotacion} onEquipos={() => ir('equipos')} />}
          </>
        )}

        {tab === 'jugadores' && pendientes.length > 0 && (
          <div className="tiquete" style={{ padding: '18px 18px 8px', marginBottom: 28 }}>
            <h2 className="subtitulo">Quieren entrar</h2>
            {pendientes.map(p => (
              <div key={p.id} style={{ padding: '12px 0' }}>
                <div style={{ fontWeight: 700 }}>{p.username}</div>
                <div style={{ fontSize: 14, overflowWrap: 'anywhere' }}>
                  {p.email} · {new Date(p.created_at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button onClick={() => accionAdmin('aprobar_jugador', { player_id: p.id })} className="btn btn-primary" style={{ flex: 1 }}><Icono n="listo" />Aceptar</button>
                  <button
                    onClick={() => {
                      if (confirm(`¿Rechazar y eliminar la solicitud de ${p.username}?`))
                        accionAdmin('rechazar_jugador', { player_id: p.id })
                    }}
                    className="btn btn-ghost"
                  >
                    Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'club' && <div className="cascada">{DEL_CLUB.filter(s => s.id !== 'fondo' || conFondo).map(s => (
          <button key={s.id} className="fila" onClick={() => ir(s.id)} style={{ minHeight: 68 }}>
            <CuadroIcono n={s.icono} />
            <span style={{ flex: 1 }}>
              <span style={{ display: 'block', fontWeight: 700 }}>{s.texto}</span>
              <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>{s.detalle}</span>
            </span>
            <span aria-hidden>→</span>
          </button>
        ))}
          <Link href="/ayuda#admin" className="fila" style={{ minHeight: 68 }}>
            <CuadroIcono n="balon" />
            <span style={{ flex: 1 }}>
              <span style={{ display: 'block', fontWeight: 700 }}>Cómo funciona</span>
              <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>El panel, paso a paso</span>
            </span>
            <span aria-hidden>→</span>
          </Link>
        </div>}

        {/* Tab content — conditional render keeps state isolated per tab */}
        {tab === 'partidos' && (
          <TabPartidos
            vuelta={vuelta}
            clubId={clubIdRef.current}
            partidos={partidos}
            players={players}
            accionAdmin={accionAdmin}
            onFlash={flash}
            onRecargarPartidos={cargarDatos}
            onPartidoDeleted={id => setPartidos(prev => prev.filter(p => p.id !== id))}
            onPartidoChanged={cargarDatos}
          />
        )}
        {tab === 'equipos' && (
          <TabEquipos
            onSinGuardar={setSinGuardar}
            partidoInicial={partidoInicial}
            partidos={partidos}
            accionAdmin={accionAdmin}
            onFlash={flash}
            onRecargarPartidos={cargarDatos}
          />
        )}
        {tab === 'jugadores' && (
          <TabJugadores
            players={players}
            playerIdsWithPush={playerIdsWithPush}
            accionAdmin={accionAdmin}
            isSuperAdmin={isSuperAdmin}
            usarUniforme={usarUniforme}
          />
        )}
        {tab === 'log'       && <TabLog active />}
        {tab === 'historial' && <TabHistorial active clubId={clubIdRef.current} />}
        {tab === 'notifs'    && <TabNotifs partidos={partidos} players={players} onFlash={flash} />}
        {tab === 'ajustes'   && <TabAjustes active isSuperAdmin={isSuperAdmin} />}
        {tab === 'fondo'     && conFondo && <TabFondo players={players} onFlash={flash} />}

        {/* Version footer */}
        <div style={{ textAlign: 'center', padding: '48px 0 16px' }}>
          <span className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', opacity: 0.5 }}>
            v{process.env.NEXT_PUBLIC_APP_VERSION}
          </span>
        </div>
      </div>

      <div className="menu-inferior-hueco" aria-hidden />
      <nav className="menu-inferior" aria-label="Secciones del panel">
        {SECCIONES.map(s => (
          <button key={s.id} onClick={() => ir(s.id)} aria-current={s.id === tab || (s.id === 'club' && deClub) ? 'page' : undefined}>
            <Icono n={s.icono} size={24} />
            {s.texto}{s.id === 'jugadores' && pendientes.length > 0 && ` (${pendientes.length})`}
          </button>
        ))}
      </nav>
    </div>
  )
}

/** En qué va el próximo partido, de la inscripción a la votación. */
function Etapas({ partido: p, conVotacion, onEquipos }: { partido: Partido; conVotacion: boolean; onEquipos: () => void }) {
  const van = [...(p.inscripciones ?? []), ...(p.invitados ?? [])].filter(x => x.estado === 'confirmado').length
  // Los que entraron después de confirmar no tienen equipo todavía.
  const [enEquipo, setEnEquipo] = useState<number | null>(null)
  useEffect(() => {
    if (!p.equipos_confirmados) { setEnEquipo(null); return }
    fetch(`/api/equipos?partido_id=${p.id}`).then(r => r.ok ? r.json() : null)
      .then(d => setEnEquipo(d?.equipos ? d.equipos.reduce((n: number, e: { jugadores?: unknown[] }) => n + (e.jugadores?.length ?? 0), 0) : null))
      .catch(() => setEnEquipo(null))
  }, [p.id, p.equipos_confirmados, van])
  const faltan = enEquipo === null ? 0 : Math.max(0, van - enEquipo)
  const etapas: { texto: string; icono: NombreIcono; estado: string; lista: boolean; falta?: boolean; accion?: () => void }[] = [
    { texto: 'Inscripciones', icono: 'personas', estado: `${van} de ${p.cupos_total}`, lista: van >= p.cupos_total },
    { texto: 'Equipos', icono: 'camiseta', estado: faltan ? `Falta${faltan === 1 ? '' : 'n'} ${faltan} por repartir` : p.equipos_confirmados ? 'Confirmados' : 'Armar', lista: !!p.equipos_confirmados && !faltan, falta: faltan > 0, accion: onEquipos },
    { texto: 'Partido', icono: 'cancha', estado: p.hora ? formatHora12(p.hora) : '', lista: !!p.resultado },
    ...(conVotacion ? [{ texto: 'Votación', icono: 'medalla' as const, estado: p.evaluaciones_abiertas ? 'Abierta' : p.evaluaciones_ya_abiertas ? 'Cerrada' : 'Al terminar', lista: !!p.evaluaciones_ya_abiertas && !p.evaluaciones_abiertas }] : []),
  ]
  return (
    <div className="cascada" style={{ marginBottom: 32 }}>
      <h2 className="subtitulo" style={{ marginBottom: 4 }}>
        {p.dia_semana.charAt(0).toUpperCase() + p.dia_semana.slice(1)} {new Date(p.fecha + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}
      </h2>
      {etapas.map(e => {
        const contenido = (
          <>
            <CuadroIcono n={e.icono} />
            <span style={{ flex: 1, fontWeight: 600 }}>{e.texto}</span>
            <span style={{ fontSize: 15, color: e.falta ? 'var(--amber)' : e.lista ? 'var(--pos)' : e.accion ? 'var(--primary)' : 'var(--text-muted)' }}>{e.lista && <Icono n="listo" size={16} />} {e.estado}{e.accion && ' →'}</span>
          </>
        )
        return e.accion
          ? <button key={e.texto} className="fila" onClick={e.accion}>{contenido}</button>
          : <div key={e.texto} className="fila">{contenido}</div>
      })}
    </div>
  )
}
