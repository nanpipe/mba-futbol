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

    // Resolved server-side: reading profiles from the browser here happens
    // before any session exists, which forced the table open to anon.
    const resolverRes = await fetch('/api/auth/resolver', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'email_de', valor: raw }),
    })
    const profile = resolverRes.ok
      ? (await resolverRes.json()) as { email: string | null; ambiguo?: boolean }
      : null

    if (profile?.ambiguo) {
      setError('Ese usuario existe en más de un club. Entra con tu correo.')
      setLoading(false)
      return
    }

    if (!profile?.email) {
      setError('Usuario o contraseña incorrectos.')
      setLoading(false)
      return
    }

    const { error: authError } = await supabase.auth.signInWithPassword({
      email: profile.email,
      password,
    })

    if (authError) {
      setError('Usuario o contraseña incorrectos.')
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
        <div className="display" style={{ fontSize: 48, letterSpacing: '0.05em', lineHeight: 1 }}>
          {nombreLines.map((line, i) => (
            <span key={i}>
              {i === 1 ? <span style={{ color: 'var(--primary)' }}>{line}</span> : line}
              {i < nombreLines.length - 1 && ' '}
            </span>
          ))}
        </div>
        <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.15em', marginTop: 8 }}>
          INICIAR SESIÓN
        </div>
      </div>

      <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <FormLabel label="USUARIO O EMAIL" />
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
          <FormLabel label="CONTRASEÑA" />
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

      <p className="mono" style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', marginTop: 24 }}>
        <Link href="/recuperar" style={{ color: 'var(--text-dim)', textDecoration: 'none' }}>¿Olvidaste tu contraseña o usuario?</Link>
      </p>

      <p className="mono" style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', marginTop: 12 }}>
        ¿No tienes cuenta?{' '}
        <Link href="/registro" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Regístrate</Link>
      </p>
    </FormCenterLayout>
  )
}
