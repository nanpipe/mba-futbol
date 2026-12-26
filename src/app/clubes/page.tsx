'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { FormCenterLayout } from '@/components/FormCenterLayout'
import { FormLabel } from '@/components/FormLabel'
import { ErrorAlert } from '@/components/ErrorAlert'
import type { RespuestaMiembro } from '@/lib/miembroCliente'

const ESTADOS = {
  ok:        { texto: 'Entrar →',   color: 'var(--primary)' },
  pendiente: { texto: 'Pendiente',  color: 'var(--text-muted)' },
  baneado:   { texto: 'Suspendido', color: 'var(--text-dim)' },
}

export default function ClubesPage() {
  const supabase = createClient()
  const [datos, setDatos] = useState<RespuestaMiembro | null>(null)
  const [username, setUsername] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    const res = await fetch('/api/miembro', { cache: 'no-store' }).catch(() => null)
    if (res?.status === 401) { window.location.href = '/login'; return }
    const d = res?.ok ? await res.json().catch(() => null) : null
    if (!d) { setError('No pudimos cargar tus clubes. Revisa tu conexión.'); return }
    setError('')
    setDatos(d)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const unirse = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setError('')
    const res = await fetch('/api/miembro', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'unirse', username }),
    }).catch(() => null)
    if (res?.ok) await cargar()
    else setError((await res?.json().catch(() => null))?.error ?? 'No se pudo enviar. Intenta de nuevo.')
    setEnviando(false)
  }

  const salir = async () => {
    await supabase.auth.signOut()
    window.location.href = '/login'
  }

  const nota = { fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }

  return (
    <FormCenterLayout>
      <div style={{ padding: '40px 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="display" style={{ fontSize: 40, letterSpacing: '0.05em', lineHeight: 1, textAlign: 'center', marginBottom: 16 }}>
          Tus clubes
        </div>

        {!datos && !error && (
          <div className="mono pulsing" style={{ ...nota, textAlign: 'center' }}>CARGANDO...</div>
        )}

        {datos?.estado === 'pendiente' && datos.club && (
          <div className="card mono" style={{ ...nota, padding: 16 }}>
            Tu solicitud a <strong style={{ color: 'var(--text)' }}>{datos.club.nombre}</strong> está pendiente.
            Podrás entrar cuando un administrador la apruebe.
          </div>
        )}

        {datos?.clubes.map(c => (
          // <a> y no <Link>: el cambio de club lo hace el servidor al recibir /<slug>.
          <a key={c.slug} href={`/${c.slug}`} className="card" style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
            padding: 16, minHeight: 56, textDecoration: 'none', color: 'var(--text)',
          }}>
            <span style={{ overflowWrap: 'anywhere' }}>{c.nombre}</span>
            <span className="mono" style={{ fontSize: 12, whiteSpace: 'nowrap', color: ESTADOS[c.estado].color }}>
              {ESTADOS[c.estado].texto}
            </span>
          </a>
        ))}

        {datos?.estado === 'sin_club' && (datos.club ? (
          <form onSubmit={unirse} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="display" style={{ fontSize: 24, lineHeight: 1.1 }}>
              Pedir unirme a {datos.club.nombre}
            </div>
            <div>
              <FormLabel label="Tu usuario en este club" />
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="tu_nombre"
                required
                minLength={3}
                maxLength={30}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="username"
                style={{ fontSize: 16 }}
              />
            </div>
            <button type="submit" disabled={enviando} className="btn btn-primary" style={{ padding: 14 }}>
              {enviando ? 'Enviando...' : 'Pedir unirme'}
            </button>
          </form>
        ) : (
          <div className="card mono" style={{ ...nota, padding: 16 }}>
            Todavía no estás en ningún club. Pide a tu administrador el enlace de tu club y ábrelo.
          </div>
        ))}

        {error && <ErrorAlert message={error} />}
        {error && !datos && (
          <button onClick={cargar} className="btn btn-primary">Reintentar</button>
        )}

        <button onClick={salir} className="btn btn-ghost" style={{ marginTop: 16 }}>Cerrar sesión</button>
      </div>
    </FormCenterLayout>
  )
}
