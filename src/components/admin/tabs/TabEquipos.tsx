'use client'

import { moduloActivo } from '@/lib/modulos'
import { useClub } from '@/hooks/useClub'
import { useState, useCallback, useEffect, useRef } from 'react'
import { useDeslizar } from '@/hooks/useDeslizar'
import { useArrastre } from '@/hooks/useArrastre'
import { festejo } from '@/lib/festejo'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { Cancha } from '@/components/Cancha'
import { ToggleSwitch } from '@/components/admin/ToggleSwitch'
import { Segmentado } from '@/components/Segmentado'
import { formatRating } from '@/lib/tier'
import { FORMACIONES, MAX_TITULARES, MIN_TITULARES, acomodar, formacionPara, insertar, lineasDe, repartir, sortear, titularesDe } from '@/lib/formacion'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { Card } from '@/components/Card'
import { ButtonGroup } from '@/components/ButtonGroup'
import type { Partido, JugadorEquipo, AdminAction } from '@/types/admin'
import { CamisetaEquipo, CuadroIcono, Icono } from '@/components/Icono'
import { NOMBRES_EQUIPO } from '@/lib/camiseta'
import { CamposMarcador, cuerpoMarcador, marcadorCompleto, marcadorDe } from '@/components/admin/CamposMarcador'
import { nombreColor } from '@/lib/planAlineacion'
import { BASE_RATING } from '@/lib/puntaje'

/** 'A', 'B'… como en NOMBRES_EQUIPO. */
type Lado = string
const VACIAS = () => Object.fromEntries(NOMBRES_EQUIPO.map(l => [l, [] as JugadorEquipo[]]))

interface Props {
  partidos: Partido[]
  /** El que se pidió desde el inicio; sin él, el próximo. */
  partidoInicial: string | null
  onSinGuardar: (si: boolean) => void
  accionAdmin: AdminAction
  onFlash: (msg: string) => void
  onRecargarPartidos: () => Promise<void>
}

export function TabEquipos({ partidos, partidoInicial, onSinGuardar, accionAdmin, onFlash, onRecargarPartidos }: Props) {
  const [equiposPartido, setEquiposPartido] = useState<Partido | null>(null)
  // Cada lista va en orden: arquero, líneas de atrás hacia adelante y banca.
  const [listas, setListas] = useState<Record<Lado, JugadorEquipo[]>>(VACIAS)
  const [formas, setFormas] = useState({ A: '2-2', B: '2-2' })
  const [porteroFijo, setPorteroFijo] = useState({ A: false, B: false })
  // Alguien ya eligió los puestos: no se vuelven a acomodar solos por posición.
  const [aMano, setAMano] = useState({ A: false, B: false })
  const [lado, setLado] = useState<Lado>('A')
  const [otra, setOtra] = useState(false)
  const [elegido, setElegido] = useState<string | null>(null)
  const [equiposConfirmado, setEquiposConfirmado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [equiposLoading, setEquiposLoading] = useState(false)
  const [equiposDraft, setEquiposDraft] = useState(false)
  useEffect(() => { onSinGuardar(equiposDraft) }, [equiposDraft, onSinGuardar])
  const [valores, setValores] = useState<string[]>([])
  const ajustes = useClub().settings
  const conRating = moduloActivo(ajustes, 'usar_rating')
  const conVotacion = moduloActivo(ajustes, 'usar_votacion')
  const [evaluacionesAbiertas, setEvaluacionesAbiertas] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const barajar = useDeslizar(raiz)
  // Todos los confirmados del partido; los que no están en ningún equipo faltan por repartir.
  const [confirmados, setConfirmados] = useState<JugadorEquipo[]>([])

  const cargarEquipos = useCallback(async (partido: Partido) => {
    setEquiposLoading(true)
    setEquiposPartido(partido)
    setEquiposConfirmado(partido.equipos_confirmados ?? false)
    setEvaluacionesAbiertas(partido.evaluaciones_abiertas ?? false)
    setValores(marcadorDe(partido))
    setEquiposDraft(false); setElegido(null); setOtra(false)
    const [res, resJugadores] = await Promise.all([
      fetch(`/api/equipos?partido_id=${partido.id}`),
      fetch('/api/equipos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'jugadores', partido_id: partido.id }) }),
    ])
    const data = await res.json()
    const dataJugadores = await resJugadores.json().catch(() => ({}))
    setConfirmados(dataJugadores.jugadores ?? [])
    if (!resJugadores.ok) onFlash(`Error: ${dataJugadores.error ?? 'no se pudo cargar la lista'}`)
    const de = (n: Lado) => (data.equipos ?? []).find((e: { nombre: string }) => e.nombre === n)
    const inicial = formacionPara((dataJugadores.jugadores ?? []).length / 2)
    setListas(Object.fromEntries(NOMBRES_EQUIPO.map(l => [l, de(l)?.jugadores ?? []])))
    setLado('A')
    setFormas({ A: de('A')?.formacion ?? inicial, B: de('B')?.formacion ?? inicial })
    setPorteroFijo({ A: !!de('A')?.portero_fijo, B: !!de('B')?.portero_fijo })
    setAMano({ A: !!de('A')?.jugadores?.length, B: !!de('B')?.jugadores?.length })
    setEquiposLoading(false)
  }, [onFlash])

  // Casi siempre se viene a armar el próximo: se abre solo.
  const primero = partidos.find(p => p.id === partidoInicial) ?? partidos[0]
  useEffect(() => {
    if (primero && !equiposPartido) cargarEquipos(primero)
  }, [primero, equiposPartido, cargarEquipos])

  const esMini = equiposPartido?.tipo === 'minitorneo'
  const lados: Lado[] = NOMBRES_EQUIPO.slice(0, equiposPartido?.colores.length ?? 2)
  const color: Record<Lado, string> = Object.fromEntries(lados.map((l, i) => [l, equiposPartido?.colores[i] ?? '']))
  const nombre: Record<Lado, string> = Object.fromEntries(lados.map(l => [l, nombreColor(color[l])]))
  // Cuatro o más no caben con nombre en una fila de celular.
  const muchos = lados.length > 3
  const hayEquipos = lados.some(l => listas[l].length > 0)
  const ladoDe = (id: string) => lados.find(l => listas[l].some(p => p.id === id))
  const sinEquipo = confirmados.filter(p => !ladoDe(p.id))
  const cambiar = (nuevas: Partial<Record<Lado, JugadorEquipo[]>>) => {
    setListas(prev => ({ ...prev, ...nuevas } as Record<Lado, JugadorEquipo[]>)); setElegido(null); setEquiposDraft(true)
  }

  /** Dos toques: el primero elige, el segundo cambia de puesto (aunque sea del otro equipo). */
  const tocar = (id: string) => {
    if (!elegido || elegido === id) { setElegido(elegido === id ? null : id); return }
    intercambiar(elegido, id)
  }
  const intercambiar = (uno: string, otro: string) => {
    const a = ladoDe(uno), b = ladoDe(otro)
    if (!a || !b) return
    const pa = listas[a].find(p => p.id === uno)!, pb = listas[b].find(p => p.id === otro)!
    const pon = (l: JugadorEquipo[]) => l.map(p => (p.id === pa.id ? pb : p.id === pb.id ? pa : p))
    cambiar({ [a]: pon(listas[a]), [b]: pon(listas[b]) })
    setAMano(prev => ({ ...prev, [a]: true, [b]: true }))
  }
  const conCancha = (l: Lado): l is 'A' | 'B' => !esMini && (l === 'A' || l === 'B')
  /** La lista con uno más, en su posición. */
  const sumar = (l: Lado, lista: JugadorEquipo[], nuevo: JugadorEquipo) => {
    if (!conCancha(l)) return [...lista, nuevo]
    if (!aMano[l]) return acomodar([...lista, nuevo], formas[l], porteroFijo[l])
    return lista.length < titularesDe(formas[l]) ? insertar(lista, nuevo, porteroFijo[l]) : [...lista, nuevo]
  }
  /** La lista sin alguien: a su puesto entra el primero de la banca y los demás no se corren. */
  const quitar = (l: Lado, id: string) => {
    const lista = listas[l], sin = lista.filter(p => p.id !== id)
    if (!conCancha(l)) return sin
    const i = lista.findIndex(p => p.id === id), n = titularesDe(formas[l])
    if (!aMano[l]) return acomodar(sin, formas[l], porteroFijo[l] && i > 0)
    return i < n && lista.length > n ? [...lista.slice(0, i), lista[n], ...lista.slice(i + 1, n), ...lista.slice(n + 1)] : sin
  }
  /** Lleva a alguien a otro equipo, o a "por repartir" si no hay destino. */
  const mover = (id: string, destino: Lado | null) => {
    const jugador = confirmados.find(p => p.id === id) ?? lados.flatMap(l => listas[l]).find(p => p.id === id)
    const de = ladoDe(id)
    if (!jugador) return
    cambiar({
      ...(de ? { [de]: quitar(de, id) } : {}),
      ...(destino ? { [destino]: sumar(destino, listas[destino], jugador) } : {}),
    })
    // Se fue el portero fijo: el que entra no tiene por qué serlo.
    if (de && conCancha(de) && listas[de][0].id === id) setPorteroFijo(prev => ({ ...prev, [de]: false }))
  }
  /** Pone a los que faltan; con `todos`, vuelve a repartir a todo el mundo. */
  const repartirAzar = (todos: boolean) => {
    const vacio = todos || !hayEquipos
    const nuevas = repartir(vacio ? confirmados : sinEquipo, lados.map(l => (vacio ? [] : listas[l])))
    if (vacio) { barajar(); setPorteroFijo({ A: false, B: false }); setAMano({ A: false, B: false }) }
    cambiar(Object.fromEntries(lados.map((l, i) => [l, !conCancha(l) ? nuevas[i]
      : vacio ? sortear(nuevas[i], formas[l], false)
      : nuevas[i].slice(listas[l].length).reduce((lista, p) => sumar(l, lista, p), listas[l])])))
  }
  /** Soltar sobre un equipo lo lleva ahí; sobre otro jugador, los cambia de puesto. */
  const soltar = (id: string, destino: string) => {
    if (destino === 'fuera') return mover(id, null)
    if (lados.includes(destino)) { if (ladoDe(id) !== destino) mover(id, destino); return }
    const a = ladoDe(id), b = ladoDe(destino)
    if (a && b) intercambiar(id, destino)
    else if (b) mover(id, b)
  }
  const { arrastrando, sobre } = useArrastre(raiz, soltar, () => setElegido(null))
  const sortearTodo = () => {
    barajar()
    cambiar({
      A: sortear(listas.A, formas.A, porteroFijo.A),
      B: sortear(listas.B, formas.B, porteroFijo.B),
    })
    setAMano({ A: false, B: false })
    raiz.current?.querySelector('[data-cancha]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const invertirColores = () => {
    cambiar({ A: listas.B, B: listas.A })
    setFormas({ A: formas.B, B: formas.A }); setPorteroFijo({ A: porteroFijo.B, B: porteroFijo.A })
    setAMano({ A: aMano.B, B: aMano.A })
  }
  /** Los dos equipos arrancan con los mismos: si cambia el número, cambia en ambos. */
  const ponerForma = (l: 'A' | 'B', f: string) => {
    const n = titularesDe(f)
    if (!n) return
    const acomoda = (x: string) => (titularesDe(x) === n ? x : FORMACIONES[n][0])
    const nuevas = { A: l === 'A' ? f : acomoda(formas.A), B: l === 'B' ? f : acomoda(formas.B) }
    setFormas(nuevas)
    const lista = (x: 'A' | 'B') => (aMano[x] ? listas[x] : acomodar(listas[x], nuevas[x], porteroFijo[x]))
    cambiar({ A: lista('A'), B: lista('B') })
  }

  const guardar = async (): Promise<boolean> => {
    if (!equiposPartido) return false
    const ids = (l: Lado) => listas[l].map(p => ({ id: p.id }))
    const res = await fetch('/api/equipos', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accion: 'guardar', partido_id: equiposPartido.id,
        equipos: lados.map(l => ({ jugadores: ids(l), ...(!esMini && (l === 'A' || l === 'B') ? { formacion: formas[l], portero_fijo: porteroFijo[l] } : {}) })),
      }),
    })
    const data = await res.json().catch(() => ({}))
    onFlash(res.ok ? data.mensaje ?? 'Guardado.' : `Error: ${data.error ?? 'no se pudo guardar'}`)
    if (res.ok) setEquiposDraft(false)
    return res.ok
  }

  const guardarEquiposAction = async () => {
    setGuardando(true)
    await guardar()
    setGuardando(false)
  }

  const confirmarEquiposAction = async () => {
    if (!equiposPartido || !confirm('¿Confirmar equipos y notificar a los jugadores?')) return
    setGuardando(true)
    if (!equiposDraft || await guardar()) {
      const res = await fetch('/api/equipos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'confirmar', partido_id: equiposPartido.id }) })
      const data = await res.json().catch(() => ({}))
      if (res.ok) { onFlash(data.mensaje ?? 'Confirmado.'); setEquiposConfirmado(true); festejo(); await onRecargarPartidos() }
      else onFlash(`Error: ${data.error ?? 'no se pudo confirmar'}`)
    }
    setGuardando(false)
  }

  const resetearEquiposAction = async () => {
    if (!equiposPartido || !confirm('¿Eliminar los equipos de este partido?')) return
    setEquiposLoading(true)
    const res = await fetch('/api/equipos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'resetear', partido_id: equiposPartido.id }) })
    const data = await res.json()
    if (res.ok) {
      onFlash(data.mensaje ?? 'Reseteado.')
      setListas(VACIAS()); setElegido(null)
      setPorteroFijo({ A: false, B: false }); setAMano({ A: false, B: false })
      setEquiposConfirmado(false); setEquiposDraft(false)
      await onRecargarPartidos()
    } else {
      onFlash(`Error: ${data.error}`)
    }
    setEquiposLoading(false)
  }

  const abrirEvaluacionesAction = async () => {
    if (!equiposPartido) return
    const ok = await accionAdmin('abrir_evaluaciones', { partido_id: equiposPartido.id })
    if (ok) { setEvaluacionesAbiertas(true); setEquiposPartido(prev => prev ? { ...prev, evaluaciones_abiertas: true, evaluaciones_ya_abiertas: true } : prev) }
  }

  const cerrarEvaluacionesAction = async () => {
    if (!equiposPartido || !confirm('¿Cerrar la votación y repartir los reconocimientos?')) return
    const res = await fetch('/api/evaluaciones', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ partido_id: equiposPartido.id }) })
    const data = await res.json()
    if (res.ok) { onFlash(data.mensaje ?? 'Votación cerrada.'); setEvaluacionesAbiertas(false); setEquiposPartido(prev => prev ? { ...prev, evaluaciones_abiertas: false } : prev); await onRecargarPartidos() }
    else onFlash(`Error: ${data.error}`)
  }

  const reabrirEvaluacionesAction = async () => {
    if (!equiposPartido || !confirm('¿Reabrir la votación? Los reconocimientos de este partido se borran y se vuelven a repartir al cerrar.')) return
    const res = await fetch('/api/evaluaciones', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ partido_id: equiposPartido.id }) })
    const data = await res.json()
    if (res.ok) { onFlash(data.mensaje ?? 'Reabiertas.'); setEvaluacionesAbiertas(true); setEquiposPartido(prev => prev ? { ...prev, evaluaciones_abiertas: true, evaluaciones_ya_abiertas: true } : prev) }
    else onFlash(`Error: ${data.error}`)
  }

  const guardarResultadoAction = async () => {
    if (!equiposPartido) return
    const cuerpo = cuerpoMarcador(equiposPartido.tipo, valores)
    const ok = await accionAdmin('registrar_resultado', { partido_id: equiposPartido.id, ...cuerpo })
    if (ok) setEquiposPartido(prev => prev ? { ...prev, ...cuerpo } : prev)
  }

  const pesos = lados.map(l => (listas[l].length ? listas[l].reduce((s, p) => s + (p.habilidad ?? BASE_RATING), 0) / listas[l].length : 0))
  // La cancha es de los partidos de dos equipos; en minitorneo se reparten listas.
  const ladoF = !esMini && (lado === 'A' || lado === 'B') ? lado : null
  const lineas = ladoF ? lineasDe(formas[ladoF]) ?? [] : []
  const titulares = ladoF ? titularesDe(formas[ladoF]) : 0
  const nombreElegido = lados.flatMap(l => listas[l]).find(p => p.id === elegido)?.username
  const banca = ladoF ? listas[lado].slice(titulares) : listas[lado]
  // En "Otra" se cuentan defensas, medios y delanteros; 4-2-3-1 se lee como 4-5-1.
  const tresLineas = [lineas[0] ?? 0, lineas.slice(1, -1).reduce((a, b) => a + b, 0), lineas.length > 1 ? lineas[lineas.length - 1] : 0]

  return (
    <div ref={raiz} id="tab-equipos" className="fade-in">
      <select
        aria-label="Partido"
        value={equiposPartido?.id ?? ''}
        onChange={e => { const p = partidos.find(pt => pt.id === e.target.value); if (p && (!equiposDraft || confirm('Los cambios de este partido no están guardados. ¿Pasar a otro y perderlos?'))) cargarEquipos(p) }}
        style={{ marginBottom: 20 }}
      >
        <option value="">Escoge un partido</option>
        {partidos.map(p => (
          <option key={p.id} value={p.id}>
            {p.dia_semana} {new Date(p.fecha + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}
            {p.tipo === 'minitorneo' ? ' · minitorneo' : ''}
            {p.equipos_confirmados ? ' · confirmados' : ''}
          </option>
        ))}
      </select>

      {!equiposPartido ? (
        <Card padding={48} style={{ textAlign: 'center' }}>
          <p className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>Selecciona un partido para gestionar los equipos.</p>
        </Card>
      ) : equiposLoading ? (
        <LoadingSpinner />
      ) : (
        <>
          {/* Por repartir: con botones, que en el celular es más rápido que arrastrar */}
          {sinEquipo.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <h2 className="subtitulo" style={{ marginBottom: 6, color: 'var(--amber)' }}>{sinEquipo.length === 1 ? 'Falta 1 por repartir' : `Faltan ${sinEquipo.length} por repartir`}</h2>
              <div style={{ color: 'var(--text-muted)', fontSize: 15, marginBottom: 12 }}>Toca la camiseta, o arrastra al jugador de su círculo hasta un equipo.</div>
              <button onClick={() => repartirAzar(false)} className="btn btn-primary" style={{ width: '100%', marginBottom: 14 }}><Icono n="recargar" /> Repartir al azar</button>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 10 }}>
                {sinEquipo.map(p => (
                  <div key={p.id} data-ficha={p.id} data-arrastra={p.id} style={{ minWidth: 0, padding: 10, borderRadius: 18, background: 'var(--bg-card)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <span data-agarre style={{ flexShrink: 0, padding: 4, margin: -4 }}><PlayerAvatar url={p.avatar_url} username={p.username} numero={p.numero} size={36} /></span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.username}</div>
                        <div style={{ fontSize: 13, color: 'var(--text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.posicion}{conRating && ` · ${formatRating(p.habilidad)}`}</div>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${lados.length === 4 ? 2 : Math.min(lados.length, 3)}, 1fr)`, gap: 6 }}>
                      {lados.map(l => (
                        <button key={l} onClick={() => mover(p.id, l)} aria-label={`${p.username} al equipo ${nombre[l]}`} className="btn btn-ghost" style={{ minWidth: 0, minHeight: 44, padding: 0 }}><CamisetaEquipo color={color[l]} size={22} /></button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {hayEquipos && (
            <>
              <Segmentado label="Equipo" opciones={lados.map(l => [l, muchos ? <span key={l} aria-label={`${nombre[l]}, ${listas[l].length}`}><CamisetaEquipo color={color[l]} /> {listas[l].length}</span> : `${nombre[l]} (${listas[l].length})`] as const)} valor={lado} onChange={setLado} />
              {conRating && (
                <div style={{ color: 'var(--text-muted)', fontSize: 15, margin: '10px 0 0' }}>
                  Promedio: {lados.map((l, i) => `${nombre[l]} ${formatRating(pesos[i])}`).join(', ')}
                </div>
              )}

              {ladoF && (
                <div style={{ margin: '20px 0' }}>
                  <Contador texto="Titulares por equipo" valor={titulares} min={MIN_TITULARES} max={MAX_TITULARES} onChange={n => { ponerForma(ladoF, FORMACIONES[n][0]); setOtra(false) }} />
                  <div role="group" aria-label="Formación" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                    {[...(FORMACIONES[titulares] ?? []), 'Otra'].map(f => {
                      const activa = f === 'Otra' ? otra || !FORMACIONES[titulares]?.includes(formas[ladoF]) : !otra && formas[ladoF] === f
                      return (
                        <button key={f} aria-pressed={activa} className={`btn ${activa ? 'btn-primary' : 'btn-ghost'}`} style={{ padding: '0 16px' }}
                          onClick={() => { if (f === 'Otra') setOtra(true); else { setOtra(false); ponerForma(ladoF, f) } }}>{f}</button>
                      )
                    })}
                  </div>
                  {(otra || !FORMACIONES[titulares]?.includes(formas[ladoF])) && (
                    <div style={{ marginTop: 12 }}>
                      {(['Defensas', 'Medios', 'Delanteros'] as const).map((texto, i) => (
                        <Contador key={texto} texto={texto} valor={tresLineas[i]} min={i === 1 ? 0 : 1} max={6}
                          onChange={n => ponerForma(ladoF, tresLineas.map((v, k) => (k === i ? n : v)).filter(Boolean).join('-'))} />
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div style={{ color: 'var(--text-muted)', fontSize: 15, margin: '16px 0' }}>Toca a dos jugadores para cambiarlos de puesto, o arrastra uno sobre el otro.</div>
              {/* Flotante: si empujara la cancha, el segundo toque caería en otro jugador. */}
              {elegido && (
                <div className="tiquete" style={{ padding: 16, position: 'fixed', zIndex: 25, left: 16, right: 16, maxWidth: 560, margin: '0 auto', bottom: 'calc(84px + env(safe-area-inset-bottom))' }}>
                  <div style={{ fontWeight: 700, marginBottom: 10 }}>{nombreElegido}: toca a otro para cambiarlos de puesto</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {lados.filter(l => l !== ladoDe(elegido)).map(l => (
                      <button key={l} onClick={() => mover(elegido, l)} className="btn btn-primary" style={{ padding: '0 16px' }}>Pasar a {nombre[l]}</button>
                    ))}
                    <button onClick={() => mover(elegido, null)} className="btn btn-ghost" style={{ padding: '0 16px' }}>Sacar</button>
                  </div>
                </div>
              )}

              {ladoF && (
                <>
                  <Cancha
                    equipos={[{ color: color[lado], formacion: formas[ladoF], portero_fijo: porteroFijo[ladoF], jugadores: listas[lado] }]}
                    elegido={elegido}
                    onTocar={tocar}
                  />
                  <div className="fila" style={{ marginTop: 8 }}>
                    <CuadroIcono n="escudo" />
                    <span style={{ flex: 1 }}>
                      <span style={{ display: 'block', fontWeight: 600 }}>Portero fijo</span>
                      <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>{porteroFijo[ladoF] ? `${listas[lado][0]?.username ?? 'El arquero'} no rota ni entra al sorteo` : 'Todos pasan por el arco'}</span>
                    </span>
                    <ToggleSwitch label="Portero fijo" checked={porteroFijo[ladoF]} onChange={v => { setPorteroFijo({ ...porteroFijo, [ladoF]: v }); setEquiposDraft(true) }} />
                  </div>
                </>
              )}

              <h2 className="subtitulo" style={{ margin: '20px 0 10px', display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ color: 'var(--primary)', display: 'flex' }}><Icono n={ladoF ? 'repetir' : 'camiseta'} size={20} /></span>{ladoF ? 'Banca, en orden de entrada' : nombre[lado]}</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                {banca.length === 0 && <span style={{ color: 'var(--text-muted)', fontSize: 15 }}>{ladoF ? 'Sin suplentes.' : 'Todavía sin jugadores.'}</span>}
                {banca.map((p, i) => (
                  <button key={p.id} data-ficha={p.id} data-arrastra={p.id} data-suelta={p.id} data-agarre onClick={() => tocar(p.id)} aria-pressed={p.id === elegido} className={`btn ${p.id === elegido ? 'btn-primary' : 'btn-ghost'}`} style={{ padding: '0 16px' }}>
                    {ladoF ? `${i + 1}. ` : ''}{p.username}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 32 }}>
                {sinEquipo.length === 0 && <button onClick={() => repartirAzar(true)} className="btn btn-ghost"><Icono n="personas" />Repartir a todos otra vez</button>}
                {!esMini && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    <button onClick={sortearTodo} className="btn btn-ghost" style={{ flex: '1 1 200px' }}><Icono n="recargar" />Sortear titulares y banca</button>
                    <button onClick={invertirColores} className="btn btn-ghost" style={{ flex: '1 1 140px' }}><Icono n="camiseta" />Invertir colores</button>
                  </div>
                )}
                {(equiposDraft || equiposConfirmado) && (
                  <button onClick={guardarEquiposAction} disabled={guardando || !equiposDraft} className={`btn ${equiposConfirmado ? 'btn-primary' : 'btn-ghost'}`}>
                    {equiposConfirmado && sinEquipo.length > 0 && !equiposDraft ? `Falta${sinEquipo.length === 1 ? '' : 'n'} ${sinEquipo.length} por repartir` : !equiposDraft ? <><Icono n="listo" /> Confirmados y guardados</> : equiposConfirmado ? 'Guardar cambios' : 'Guardar borrador'}
                  </button>
                )}
                {!equiposConfirmado && (
                  <button onClick={confirmarEquiposAction} disabled={guardando || sinEquipo.length > 0} className="btn btn-primary">
                    {sinEquipo.length > 0 ? 'Reparte a todos para confirmar' : <><Icono n="campana" /> Confirmar y avisar a los jugadores</>}
                  </button>
                )}
                {equiposConfirmado && equiposDraft && <div style={{ color: 'var(--text-muted)', fontSize: 14 }}>Ya están confirmados: guardar no manda otro aviso.</div>}
                <button onClick={resetearEquiposAction} disabled={guardando} className="btn btn-danger"><Icono n="borrar" /> Borrar los equipos</button>
              </div>
            </>
          )}

          {arrastrando && (
            <div className="zonas-soltar">
              {lados.map(l => (
                <div key={l} data-suelta={l} className={sobre === l ? 'encima' : undefined}><CamisetaEquipo color={color[l]} size={26} />{nombre[l]} ({listas[l].length})</div>
              ))}
              {ladoDe(arrastrando) && <div data-suelta="fuera" className={sobre === 'fuera' ? 'encima' : undefined}><Icono n="cerrar" size={22} />Sacar</div>}
            </div>
          )}

          {/* Resultado */}
          <details>
            <summary className="fila"><CuadroIcono n="trofeo" />Marcador</summary>
            <div style={{ padding: '16px 0 24px' }}>
              <CamposMarcador colores={equiposPartido.colores} valores={valores} onChange={setValores} />
              <button onClick={guardarResultadoAction} disabled={!marcadorCompleto(valores)} className="btn btn-ghost" style={{ marginTop: 14 }}>
                {esMini ? 'Guardar puntos' : 'Guardar resultado'}
              </button>
            </div>
          </details>

          {/* Evaluaciones */}
          {conVotacion && <details>
            <summary className="fila"><CuadroIcono n="medalla" />Votación{evaluacionesAbiertas ? ' (abierta)' : ''}</summary>
            <div style={{ padding: '16px 0 24px' }}>
            <ButtonGroup gap={8} style={{ flexWrap: 'wrap', marginBottom: 8 }}>
              {!evaluacionesAbiertas ? (
                <>
                  {!equiposPartido.evaluaciones_ya_abiertas && <button onClick={abrirEvaluacionesAction} className="btn btn-ghost" style={{ padding: '10px 16px' }}>
                    <Icono n="medalla" /> Abrir votación
                  </button>}
                  {equiposPartido.evaluaciones_ya_abiertas && (
                    <button onClick={reabrirEvaluacionesAction} className="btn btn-ghost" style={{ padding: '10px 16px' }}>
                      <Icono n="recargar" /> Reabrir votación
                    </button>
                  )}
                </>
              ) : (
                <button onClick={cerrarEvaluacionesAction} className="btn btn-primary">
                  <Icono n="medalla" /> Cerrar votación
                </button>
              )}
            </ButtonGroup>
            <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.6 }}>
              {evaluacionesAbiertas
                ? 'Los jugadores pueden votar reconocimientos. Al cerrar se reparten.'
                : 'Al abrir, los jugadores confirmados pueden votar reconocimientos entre pares.'}
            </div>
            </div>
          </details>}
        </>
      )}
    </div>
  )
}

function Contador({ texto, valor, min, max, onChange }: { texto: string; valor: number; min: number; max: number; onChange: (n: number) => void }) {
  const boton = (n: number, signo: string, nombre: string) => (
    <button type="button" aria-label={`${nombre} ${texto.toLowerCase()}`} disabled={n < min || n > max} onClick={() => onChange(n)} className="btn btn-ghost" style={{ width: 48, padding: 0, fontSize: 20 }}>{signo}</button>
  )
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 56 }}>
      <span style={{ flex: 1, fontWeight: 600 }}>{texto}</span>
      {boton(valor - 1, '−', 'Menos')}
      <span aria-live="polite" style={{ width: 28, textAlign: 'center', fontWeight: 800, fontSize: 20 }}>{valor}</span>
      {boton(valor + 1, '+', 'Más')}
    </div>
  )
}
