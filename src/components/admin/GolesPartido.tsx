'use client'

import { useEffect, useState } from 'react'
import { Contador } from '@/components/Contador'
import { CamisetaEquipo, Icono } from '@/components/Icono'

interface Jugador { id: string; username: string; color: 'blanco' | 'negro' | 'morado' | null; goles: number }

/** Quién metió los goles de un partido ya cerrado. Opcional: lo que nadie recuerde queda sin asignar. */
export function GolesPartido({ partidoId }: { partidoId: string }) {
  const [jugadores, setJugadores] = useState<Jugador[] | null>(null)
  const [total, setTotal] = useState(0)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<{ error: boolean; texto: string } | null>(null)

  useEffect(() => {
    let vigente = true
    fetch(`/api/admin?accion=goles_partido&partido_id=${partidoId}`)
      .then(async r => {
        const d = await r.json()
        if (!r.ok) throw new Error(d.error)
        if (vigente) { setJugadores(d.jugadores); setTotal(d.total) }
      })
      .catch(() => { if (vigente) setAviso({ error: true, texto: 'No se pudieron cargar los goles.' }) })
    return () => { vigente = false }
  }, [partidoId])

  const asignados = (jugadores ?? []).reduce((s, j) => s + j.goles, 0)
  const faltan = total - asignados

  const guardar = async () => {
    setGuardando(true)
    try {
      const r = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'guardar_goles', partido_id: partidoId, goles: jugadores!.map(j => ({ player_id: j.id, goles: j.goles })) }),
      })
      const d = await r.json().catch(() => ({}))
      setAviso({ error: !r.ok, texto: r.ok ? d.mensaje : d.error ?? 'No se pudo guardar.' })
    } catch {
      setAviso({ error: true, texto: 'Error de conexión. Intenta de nuevo.' })
    } finally {
      setGuardando(false)
    }
  }

  if (jugadores && (total === 0 || jugadores.length === 0)) return null

  return (
    <div className="fade-in">
      <div style={{ fontWeight: 700, marginBottom: 4 }}><Icono n="balon" /> ¿Quién metió los goles?</div>
      {jugadores && (
        <>
          <div style={{ fontSize: 14, color: faltan < 0 ? 'var(--red)' : 'var(--text-muted)', marginBottom: 12 }}>
            {faltan === 0 ? 'Todos asignados.'
              : faltan < 0 ? `Sobran ${-faltan}: el marcador tiene ${total}.`
              : `${faltan} sin asignar. Autogoles, invitados o los que nadie recuerde se dejan así.`}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {jugadores.map(j => (
              <Contador key={j.id} valor={j.goles} max={j.goles + Math.max(0, faltan)} de={`a ${j.username}`}
                set={n => { setAviso(null); setJugadores(js => js!.map(x => (x.id === j.id ? { ...x, goles: n } : x))) }}
                label={<span style={{ fontSize: 15, color: 'var(--text)', overflowWrap: 'anywhere' }}>{j.color && <CamisetaEquipo color={j.color} />} {j.username}</span>} />
            ))}
          </div>
          <button onClick={guardar} disabled={guardando || faltan < 0} className="btn btn-primary" style={{ marginTop: 14 }}>
            {guardando ? 'Guardando...' : 'Guardar goles'}
          </button>
        </>
      )}
      {aviso && <div role="status" style={{ fontSize: 14, marginTop: 10, color: aviso.error ? 'var(--red)' : 'var(--pos)' }}>{aviso.texto}</div>}
    </div>
  )
}
