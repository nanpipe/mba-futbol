'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import { FormCenterLayout } from '@/components/FormCenterLayout'
import { FormLabel } from '@/components/FormLabel'
import { ErrorAlert } from '@/components/ErrorAlert'
import { Icono } from '@/components/Icono'

/** El club activo según el servidor; null si no se pudo preguntar. */
const cargarClub = (): Promise<{ nombre: string; slug: string } | null> =>
  fetch('/api/club')
    .then(r => r.json())
    .then(d => d.club ?? null)
    .catch((err) => {
      console.error('[registro] club fetch failed:', err)
      return null
    })

const CORREO_EN_USO = 'Ese correo ya tiene cuenta. Inicia sesión y pide unirte.'

export default function RegistroPage() {
  const supabase = createClient()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [exito, setExito] = useState(false)
  const [clubNombre, setClubNombre] = useState('')

  useEffect(() => {
    cargarClub().then(c => { if (c) setClubNombre(c.nombre) })
  }, [])

  const handleRegistro = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    if (password !== confirm) {
      setError('Las contraseñas no coinciden.')
      setLoading(false)
      return
    }
    if (password.length < 8) {
      setError('La contraseña debe tener mínimo 8 caracteres.')
      setLoading(false)
      return
    }

    const usernameClean = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '')
    if (usernameClean.length < 3) {
      setError('El usuario debe tener mínimo 3 caracteres (solo letras, números y _).')
      setLoading(false)
      return
    }

    // Verificar username disponible (server-side: profiles is not readable
    // from the browser before login)
    const dispRes = await fetch('/api/auth/resolver', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'username_disponible', valor: usernameClean }),
    })
    const disp = dispRes.ok ? await dispRes.json() : { disponible: true }

    if (!disp.disponible) {
      setError('Ese nombre de usuario ya está en uso. Elige otro.')
      setLoading(false)
      return
    }

    // Se pregunta aquí y no al montar: sin slug la cuenta nacería en otro club.
    const club = await cargarClub()
    if (!club?.slug) {
      setError('No pudimos cargar el club. Revisa tu conexión e intenta de nuevo.')
      setLoading(false)
      return
    }

    // Crear cuenta en Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        // Usuario y club: ninguno da privilegios, el perfil nace sin aprobar.
        // La IP la sella el servidor abajo, para que no se pueda inventar.
        data: { username: usernameClean, club_slug: club.slug }
      }
    })

    // Con confirmación de correo, Supabase no da error si ya existe: devuelve
    // un usuario sin identidades.
    if (authData.user && authData.user.identities?.length === 0) {
      setError(CORREO_EN_USO)
      setLoading(false)
      return
    }

    if (authError || !authData.user) {
      if (authError?.message.includes('already registered')) {
        setError(CORREO_EN_USO)
      } else {
        setError(authError?.message ?? 'Error al crear la cuenta.')
      }
      setLoading(false)
      return
    }

    // El trigger de DB crea el perfil sin IP; el servidor la sella acá.
    // Antes del aviso a admins, para que el perfil ya esté completo cuando lo abran.
    try {
      await fetch('/api/auth/stamp-registro', { method: 'POST' })
    } catch (err) {
      console.error('[registro] stamp-registro failed:', err)
    }

    // Notify admins of new signup request (fire-and-forget)
    fetch('/api/notify/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: usernameClean }),
    }).catch((err) => console.error('[registro] notify/signup failed:', err))

    setExito(true)
    setLoading(false)
  }

  if (exito) {
    return (
      <FormCenterLayout>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 24 }}><Icono n="balon" size={48} /></div>
          <h2 className="display" style={{ fontSize: 32, marginBottom: 16 }}>¡Registro exitoso!</h2>
          <p className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: 32 }}>
            Tu solicitud fue enviada al administrador.<br />
            Recibirás acceso una vez que sea aprobada.<br />
            <span style={{ color: 'var(--text-dim)', fontSize: 13 }}>Revisa tu email para confirmar tu cuenta.</span>
          </p>
          <Link href="/login" className="btn btn-primary">Ir al login</Link>
        </div>
      </FormCenterLayout>
    )
  }

  return (
    <FormCenterLayout>
      <div style={{ padding: '40px 0' }}>
        <div style={{ marginBottom: 48, textAlign: 'center' }}>
          <div className="display" style={{ fontSize: 48, lineHeight: 1 }}>
            {clubNombre || 'Fútbol Club'}
          </div>
          <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 8 }}>
            Crear cuenta
          </div>
        </div>

        <form onSubmit={handleRegistro} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <FormLabel label="Usuario" />
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="tu_nombre"
              required
              autoComplete="username"
            />
            <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 6 }}>
              Solo letras, números y _ · mínimo 3 caracteres
            </div>
          </div>

          <div>
            <FormLabel label="Email" />
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="tu@email.com"
              required
              autoComplete="email"
            />
            <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 6 }}>
              Te avisamos aquí si entras desde lista de espera
            </div>
          </div>

          <div>
            <FormLabel label="Contraseña" />
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="new-password"
            />
          </div>

          <div>
            <FormLabel label="Confirmar contraseña" />
            <input
              type="password"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="new-password"
            />
          </div>

          {error && <ErrorAlert message={error} />}

          <button type="submit" disabled={loading} className="btn btn-primary" style={{ marginTop: 8, padding: '14px' }}>
            {loading ? 'Creando cuenta...' : 'Crear cuenta'}
          </button>
        </form>

        <p className="mono" style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', marginTop: 32 }}>
          ¿Ya tienes cuenta?{' '}
          <Link href="/login" style={{ color: 'var(--primary)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Inicia sesión</Link>
        </p>
      </div>
    </FormCenterLayout>
  )
}
