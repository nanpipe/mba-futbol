'use client'

import { useState, useEffect, useCallback } from 'react'
import { FormCenterLayout } from '@/components/FormCenterLayout'
import { FormLabel } from '@/components/FormLabel'
import { ErrorAlert } from '@/components/ErrorAlert'
import { ErrorReintentar } from '@/components/ErrorReintentar'

type Club = {
  id: string; nombre: string; slug: string; ciudad: string | null
  aprobados: number; tiene_superadmin: boolean
}

const proponerSlug = (nombre: string) => nombre
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 30).replace(/-+$/, '')

const nota = { fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }
const columna = { display: 'flex', flexDirection: 'column', gap: 12 } as const

/** Devuelve el mensaje de error, o '' si salió bien. */
async function enviar(cuerpo: object): Promise<string> {
  const res = await fetch('/api/plataforma', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  }).catch(() => null)
  if (res?.ok) return ''
  return (await res?.json().catch(() => null))?.error ?? 'No se pudo enviar. Intenta de nuevo.'
}

function TarjetaClub({ club, recargar }: { club: Club; recargar: () => Promise<void> }) {
  const [username, setUsername] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [error, setError] = useState('')
  const enlace = `https://${window.location.host}/${club.slug}`

  const compartir = async () => {
    try {
      if (navigator.share) await navigator.share({ title: club.nombre, url: enlace })
      else { await navigator.clipboard.writeText(enlace); setCopiado(true) }
    } catch (e) {
      // Cerrar la hoja de compartir no es un error; el enlace igual está a la vista.
      if ((e as Error).name !== 'AbortError') setError('No se pudo copiar. Mantén presionado el enlace.')
    }
  }

  const nombrar = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    const fallo = await enviar({ accion: 'nombrar_superadmin', club_id: club.id, username })
    setError(fallo)
    if (!fallo) await recargar()
    setEnviando(false)
  }

  return (
    <div className="card" style={{ ...columna, padding: 16 }}>
      <div>
        <div className="display" style={{ fontSize: 24, lineHeight: 1.1, overflowWrap: 'anywhere' }}>{club.nombre}</div>
        <div className="mono" style={nota}>
          {club.ciudad ? `${club.ciudad} · ` : ''}{club.aprobados} {club.aprobados === 1 ? 'aprobado' : 'aprobados'}
        </div>
      </div>
      <div className="mono" style={{ ...nota, overflowWrap: 'anywhere', userSelect: 'all' }}>{enlace}</div>
      <button type="button" onClick={compartir} className="btn btn-ghost">
        {copiado ? 'Copiado ✓' : 'Copiar o compartir'}
      </button>
      {!club.tiene_superadmin && (
        <form onSubmit={nombrar} style={columna}>
          <div className="mono" style={nota}>
            1. Que se registre en el enlace.<br />2. Escribe aquí su usuario.
          </div>
          <input
            type="text"
            aria-label={`Usuario del superadmin de ${club.nombre}`}
            value={username}
            onChange={e => setUsername(e.target.value)}
            placeholder="usuario"
            required
            maxLength={64}
            autoCapitalize="none"
            autoCorrect="off"
          />
          <button type="submit" disabled={enviando} className="btn btn-primary">
            {enviando ? 'Enviando...' : 'Nombrar superadmin'}
          </button>
        </form>
      )}
      {error && <ErrorAlert message={error} />}
    </div>
  )
}

export default function PlataformaPage() {
  const [clubes, setClubes] = useState<Club[] | null>(null)
  const [estado, setEstado] = useState<'ok' | 'sin_permiso' | 'error'>('ok')
  const [nombre, setNombre] = useState('')
  const [slugEditado, setSlugEditado] = useState<string | null>(null)
  const [ciudad, setCiudad] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const slug = slugEditado ?? proponerSlug(nombre)

  const cargar = useCallback(async () => {
    const res = await fetch('/api/plataforma', { cache: 'no-store' }).catch(() => null)
    if (res?.status === 401 || res?.status === 403) { setEstado('sin_permiso'); return }
    const d = res?.ok ? await res.json().catch(() => null) : null
    if (!d) { setEstado('error'); return }
    setClubes(d.clubes)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const crear = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    const fallo = await enviar({ accion: 'crear_club', nombre, slug, ciudad: ciudad.trim() })
    setError(fallo)
    if (!fallo) {
      setNombre(''); setSlugEditado(null); setCiudad('')
      await cargar()
    }
    setEnviando(false)
  }

  if (estado === 'error') return <ErrorReintentar />
  if (estado === 'sin_permiso') {
    return (
      <FormCenterLayout>
        <div style={{ ...columna, textAlign: 'center' }}>
          <ErrorAlert message="No tienes permiso para ver esta pantalla." />
          <a href="/" className="btn btn-primary">Ir al inicio</a>
        </div>
      </FormCenterLayout>
    )
  }

  return (
    <div className="container" style={{ ...columna, gap: 16, paddingTop: 32, paddingBottom: 48 }}>
      <div className="display" style={{ fontSize: 40, lineHeight: 1 }}>Plataforma</div>

      <form onSubmit={crear} className="card" style={{ ...columna, padding: 16 }}>
        <div className="display" style={{ fontSize: 24 }}>Crear club</div>
        <div>
          <FormLabel label="Nombre" required />
          <input type="text" value={nombre} onChange={e => setNombre(e.target.value)} required maxLength={40} />
        </div>
        <div>
          <FormLabel label="Enlace" required />
          <input
            type="text"
            value={slug}
            onChange={e => setSlugEditado(e.target.value.toLowerCase())}
            required
            minLength={2}
            maxLength={30}
            autoCapitalize="none"
            autoCorrect="off"
          />
        </div>
        <div>
          <FormLabel label="Ciudad" />
          <input type="text" value={ciudad} onChange={e => setCiudad(e.target.value)} maxLength={60} />
        </div>
        {error && <ErrorAlert message={error} />}
        <button type="submit" disabled={enviando} className="btn btn-primary">
          {enviando ? 'Creando...' : 'Crear club'}
        </button>
      </form>

      {!clubes && <div className="mono pulsing" style={{ ...nota, textAlign: 'center' }}>CARGANDO...</div>}
      {clubes?.map(c => <TarjetaClub key={c.id} club={c} recargar={cargar} />)}
    </div>
  )
}
