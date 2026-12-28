'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import { FormCenterLayout } from '@/components/FormCenterLayout'
import { FormLabel } from '@/components/FormLabel'
import { ErrorAlert } from '@/components/ErrorAlert'
import { useClub } from '@/hooks/useClub'

export default function LoginPage() {
  const supabase = createClient()
  const club = useClub()
  const nombreLines = club.nombre.split(' ')
  const [identifier, setIdentifier] = useState('')  // username or email
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    const raw = identifier.trim().toLowerCase()

    // Con correo se entra directo. Con usuario entra el servidor, que es quien
    // sabe el correo y no lo entrega.
    let fallo: string | null
    if (raw.includes('@')) {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: raw, password })
      fallo = authError ? 'Usuario o contraseña incorrectos.' : null
    } else {
      const res = await fetch('/api/auth/resolver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'entrar', valor: raw, password }),
      }).catch(() => null)
      fallo = res?.ok ? null
        : (await res?.json().catch(() => null))?.error ?? 'No se pudo entrar. Revisa tu conexión e intenta de nuevo.'
    }

    if (fallo) {
      setError(fallo)
      setLoading(false)
      return
    }

    // Pendiente, sin perfil aquí o con varios clubes: /clubes lo explica.
    const yo = await fetch('/api/miembro', { cache: 'no-store' })
      .then(r => r.json())
      .catch(() => null)
    if (yo?.estado !== 'ok') {
      window.location.href = '/clubes'
      return
    }

    // Solo registra el ingreso; si falla, igual se entra. Va después de
    // /api/miembro, que es quien deja puesta la cookie del club.
    await fetch('/api/auth/log-login', { method: 'POST' }).catch(() => {})

    window.location.href = '/'
  }

  return (
    <FormCenterLayout>
      {/* Logo */}
      <div style={{ marginBottom: 48, textAlign: 'center' }}>
        <div className="display" style={{ fontSize: 48, lineHeight: 1 }}>
          {nombreLines.map((line, i) => (
            <span key={i}>
              {i === 1 ? <span style={{ color: 'var(--primary)' }}>{line}</span> : line}
              {i < nombreLines.length - 1 && ' '}
            </span>
          ))}
        </div>
        <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 8 }}>
          Iniciar sesión
        </div>
      </div>

      <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <FormLabel label="Usuario o email" />
          <input
            type="text"
            value={identifier}
            onChange={e => setIdentifier(e.target.value)}
            placeholder="tu_usuario o correo@ejemplo.com"
            required
            autoComplete="username"
            inputMode="email"
          />
        </div>

        <div>
          <FormLabel label="Contraseña" />
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete="current-password"
          />
        </div>

        {error && <ErrorAlert message={error} />}

        <button type="submit" disabled={loading} className="btn btn-primary" style={{ marginTop: 8, padding: '14px' }}>
          {loading ? 'Entrando...' : 'Entrar'}
        </button>
      </form>

      <p className="mono" style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', marginTop: 24 }}>
        <Link href="/recuperar" style={{ color: 'var(--text-dim)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>¿Olvidaste tu contraseña o usuario?</Link>
      </p>

      <p className="mono" style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', marginTop: 12 }}>
        ¿No tienes cuenta?{' '}
        <Link href="/registro" style={{ color: 'var(--primary)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Regístrate</Link>
      </p>
    </FormCenterLayout>
  )
}
