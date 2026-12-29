'use client'

import { useEffect, useRef, useState } from 'react'
import { Contador } from '@/components/Contador'
import { Segmentado } from '@/components/Segmentado'
import { CamisetaEquipo, Icono } from '@/components/Icono'
import { PlayerAvatar } from '@/components/PlayerAvatar'

interface Jugador {
  id: string; username: string; avatar_url: string | null; numero: number | null
  color: string | null; goles: number; asistencias: number
}
export type ListaGoles = { player_id: string; goles: number; asistencias: number }[]

/**
 * Quién metió los goles y quién los puso. Lo que nadie recuerde queda sin asignar.
 * Con `onCambio` va dentro de otro formulario: ese guarda y manda su marcador en `total`.
 */
export function GolesPartido({ partidoId, total: totalDeAfuera, onCambio, onGuardado }: {
  partidoId: string
  total?: number
  onCambio?: (lista: ListaGoles) => void
  onGuardado?: () => void
}) {
  const [jugadores, setJugadores] = useState<Jugador[] | null>(null)
  const [totalGuardado, setTotalGuardado] = useState(0)
  const [que, setQue] = useState<'goles' | 'asistencias'>('goles')
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<{ error: boolean; texto: string } | null>(null)
  const avisar = useRef(onCambio)
  avisar.current = onCambio

  useEffect(() => {
    let vigente = true
    fetch(`/api/admin?accion=goles_partido&partido_id=${partidoId}`)
      .then(async r => {
        const d = await r.json()
        if (!r.ok) throw new Error(d.error)
        if (vigente) { setJugadores(d.jugadores); setTotalGuardado(d.total) }
      })
      .catch(() => { if (vigente) setAviso({ error: true, texto: 'No se pudieron cargar los jugadores. Recarga la página.' }) })
    return () => { vigente = false }
  }, [partidoId])

  const lista = (jugadores ?? []).map(j => ({ player_id: j.id, goles: j.goles, asistencias: j.asistencias }))
  // Solo cuando cambian los jugadores: `lista` es nueva en cada render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (jugadores) avisar.current?.(lista) }, [jugadores])

  const total = totalDeAfuera ?? totalGuardado
  const sobran = (campo: 'goles' | 'asistencias') => (jugadores ?? []).reduce((s, j) => s + j[campo], 0) - total
  const faltan = -sobran(que)

  const guardar = async () => {
    setGuardando(true)
    try {
      const r = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'guardar_goles', partido_id: partidoId, goles: lista }),
      })
      const d = await r.json().catch(() => ({}))
      setAviso({ error: !r.ok, texto: r.ok ? d.mensaje : d.error ?? 'No se pudo guardar.' })
      if (r.ok) onGuardado?.()
    } catch {
      setAviso({ error: true, texto: 'Error de conexión. Intenta de nuevo.' })
    } finally {
      setGuardando(false)
    }
  }

  if (jugadores && jugadores.length === 0) return null

  return (
    <div className="fade-in">
      <div style={{ fontWeight: 700, marginBottom: 10 }}><Icono n="balon" /> Goles y asistencias</div>
      {jugadores && total === 0 && <div style={{ fontSize: 15, color: 'var(--text-muted)' }}>Quedó 0 a 0: no hay nada que repartir.</div>}
      {jugadores && total > 0 && (
        <>
          <Segmentado label="Qué anotar" opciones={[['goles', 'Goles'], ['asistencias', 'Asistencias']]} valor={que} onChange={setQue} />
          <div style={{ fontSize: 14, lineHeight: 1.5, color: faltan < 0 ? 'var(--red)' : 'var(--text-muted)', margin: '10px 0 12px' }}>
            {faltan < 0 ? `Sobran ${-faltan}: el marcador tiene ${total}.`
              : que === 'goles'
                ? faltan === 0 ? 'Todos asignados.' : `${faltan} sin asignar. Autogoles, invitados o los que nadie recuerde se dejan así.`
                : 'Quién dio el pase. No todo gol tiene uno.'}
          </div>
          <div key={que} className="entra-der" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {jugadores.map(j => (
              <Contador key={j.id} valor={j[que]} max={j[que] + Math.max(0, faltan)} de={`${que} de ${j.username}`}
                set={n => { setAviso(null); setJugadores(js => js!.map(x => (x.id === j.id ? { ...x, [que]: n } : x))) }}
                label={
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, color: 'var(--text)' }}>
                    <PlayerAvatar url={j.avatar_url} username={j.username} numero={j.numero} size={32} />
                    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.username}</span>
                    {j.color && <CamisetaEquipo color={j.color} />}
                  </span>} />
            ))}
          </div>
        </>
      )}
      {jugadores && !onCambio && (
        <button onClick={guardar} disabled={guardando || sobran('goles') > 0 || sobran('asistencias') > 0} className="btn btn-primary" style={{ marginTop: 14 }}>
          {guardando ? 'Guardando...' : 'Guardar goles y asistencias'}
        </button>
      )}
      {aviso && <div role="status" style={{ fontSize: 14, marginTop: 10, color: aviso.error ? 'var(--red)' : 'var(--pos)' }}>{aviso.texto}</div>}
    </div>
  )
}
