'use client'

import { moduloActivo } from '@/lib/modulos'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import { salir } from '@/lib/salir'
import { cargarMiembro, type MiembroCliente } from '@/lib/miembroCliente'
import { ErrorReintentar } from '@/components/ErrorReintentar'
import { POSICION_ICONO } from '@/lib/posiciones'
import { Numero } from '@/components/Numero'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { ErrorAlert } from '@/components/ErrorAlert'
import { useClub } from '@/hooks/useClub'
import { BASE_RATING } from '@/lib/puntaje'
import { ratingTierStyle, formatRating } from '@/lib/tier'
import { AniosJugador } from '@/components/AniosJugador'
import { numeroDeUsername } from '@/lib/numeroCamiseta'
import type { TemporadasJugador } from '@/lib/temporadas'
import { InvitadosGuardados } from '@/components/InvitadosGuardados'
import { fechaColombia } from '@/lib/promoHora'
import { AUSENCIA_MAX_DIAS } from '@/lib/ausencia'
import { RecorteFotoModal } from '@/components/admin/RecorteFotoModal'
import { recortarAvatar } from '@/lib/imagen'

import { POSICIONES, type Posicion } from '@/lib/posiciones'
import { CuadroIcono, Icono, type NombreIcono } from '@/components/Icono'
import { Aviso } from '@/components/Aviso'

interface ProfileData {
  username: string
  email: string
  avatar_url: string | null
  numero: number | null
  created_at: string
  posicion: Posicion
  posiciones?: Posicion[]
  habilidad: number
  role?: string
  ausente_desde?: string | null
  ausente_hasta?: string | null
}

/** Un ajuste por renglón, plegado: antes eran seis formularios abiertos en fila. */
function Section({ title, icono, children, abierto }: { title: string; icono: NombreIcono; children: React.ReactNode; abierto?: boolean }) {
  return (
    <details open={abierto}>
      <summary className="fila"><CuadroIcono n={icono} />{title}</summary>
      <div style={{ padding: '16px 0 24px' }}>{children}</div>
    </details>
  )
}

/** Línea del puntaje de los últimos partidos. */
function Tendencia({ puntos }: { puntos: number[] }) {
  if (puntos.length < 2) return null
  const min = Math.min(...puntos), alto = Math.max(...puntos) - min || 1
  const xy = puntos.map((p, i) => [6 + (i * 338) / (puntos.length - 1), 84 - ((p - min) / alto) * 72] as const)
  const [fx, fy] = xy[xy.length - 1]
  return (
    <div style={{ marginBottom: 28 }}>
      <h2 className="subtitulo" style={{ marginBottom: 8 }}>Tus últimos {puntos.length} partidos</h2>
      <svg viewBox="0 0 350 96" width="100%" fill="none" role="img" aria-label={`Tu puntaje pasó de ${formatRating(puntos[0])} a ${formatRating(puntos[puntos.length - 1])}`}>
        <path className="traza" pathLength={1} d={'M' + xy.map(p => p.join(' ')).join('L')} stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <circle className="salta" style={{ animationDelay: '1.1s', transformBox: 'fill-box', transformOrigin: 'center' }} cx={fx} cy={fy} r="6" fill="var(--primary)" />
      </svg>
    </div>
  )
}

const filaEnlace: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  width: '100%', minHeight: 44, marginTop: 8, textDecoration: 'none',
}

export default function PerfilPage() {
  const supabase = createClient()
  const club = useClub()
  const [yo, setYo] = useState<MiembroCliente | null>(null)
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [puntaje, setPuntaje] = useState<{ puesto: number; de: number; puntos: number[] } | null>(null)
  // Números año por año (lib/temporadas.ts). La tarjeta muestra solo el año en
  // curso: cada enero todos arrancan en ceros, y lo de antes queda en "Tus años".
  const [temporadas, setTemporadas] = useState<TemporadasJugador | null>(null)
  const [numero, setNumero] = useState('')
  const [loading, setLoading] = useState(true)
  const [fallo, setFallo] = useState(false)

  // Positions (up to 2)
  const [posiciones, setPosiciones] = useState<Posicion[]>([])
  const [savingPos, setSavingPos] = useState(false)
  const togglePos = (p: Posicion) => {
    setPosiciones(prev => {
      if (p === 'cualquiera') return ['cualquiera']
      const base = prev.filter(x => x !== 'cualquiera')
      if (base.includes(p)) return base.filter(x => x !== p)
      if (base.length >= 2) return [base[1], p] // keep newest two
      return [...base, p]
    })
  }

  // Email
  const [newEmail, setNewEmail] = useState('')
  const [savingEmail, setSavingEmail] = useState(false)
  const [emailSent, setEmailSent] = useState(false)

  // Password
  const [newPass, setNewPass] = useState('')
  const [confirmPass, setConfirmPass] = useState('')
  const [savingPass, setSavingPass] = useState(false)
  const [nuevoUsuario, setNuevoUsuario] = useState('')

  // Avatar
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [avatarPorRecortar, setAvatarPorRecortar] = useState<File | null>(null)
  const [avatarStatus, setAvatarStatus] = useState('')

  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  const flash = (tipo: 'ok' | 'error', texto: string) => {
    setMensaje({ tipo, texto })
  }

  // Ausencia — self-service only for admins/superadmins. Players get it from an
  // admin; /api/admin rejects anyone else, so hiding the section isn't the guard.
  const [ausenciaHasta, setAusenciaHasta] = useState('')
  const [savingAusencia, setSavingAusencia] = useState(false)
  const hoy = fechaColombia()
  const conRating = moduloActivo(club.settings, 'usar_rating')
  const conVotacion = moduloActivo(club.settings, 'usar_votacion')
  const conGoles = moduloActivo(club.settings, 'usar_goles')
  // El número guardado, o el del username (la convención del club: `alexis16` → 16).
  const dorsal = profile?.numero != null ? String(profile.numero) : numeroDeUsername(profile?.username)
  const esteAnio = temporadas?.anios.find(x => x.anio === temporadas.actual) ?? null
  const esAdmin = profile?.role === 'admin' || profile?.role === 'superadmin'
  const ausenteActiva = !!profile?.ausente_hasta && profile.ausente_hasta >= hoy
  const fechaLarga = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })

  const guardarAusencia = async (hasta: string) => {
    if (!yo) return
    setSavingAusencia(true)
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'marcar_ausencia', player_id: yo.perfil.id, hasta }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { flash('error', data.error ?? 'No se pudo guardar.'); return }
      flash('ok', data.mensaje ?? 'Listo.')
      setAusenciaHasta('')
      await cargarDatos()
    } finally {
      setSavingAusencia(false)
    }
  }

  const cargarDatos = useCallback(async () => {
    const [m, { data: { user } }] = await Promise.all([
      cargarMiembro().catch(() => { setFallo(true); return null }),
      supabase.auth.getUser(),
    ])
    if (!m) return
    if (!user) { window.location.href = '/login'; return }
    setYo(m)
    const { data: prof } = await supabase
      .from('profiles')
      .select('username, avatar_url, numero, created_at, posicion, posiciones, habilidad, role, ausente_desde, ausente_hasta')
      .eq('id', m.perfil.id)
      .single()

    if (prof) {
      setProfile({ ...prof, email: user.email ?? '' } as ProfileData)
      const pos = (prof.posiciones as Posicion[] | null)
      setPosiciones(pos?.length ? pos : (prof.posicion ? [prof.posicion as Posicion] : []))
      setNewEmail(user.email ?? '')
      setNumero(prof.numero == null ? '' : String(prof.numero))
    }

    // Adornos: si fallan, el perfil sale igual sin ellos.
    fetch('/api/puntaje').then(r => (r.ok ? r.json() : null)).then(d => {
      const yo = d?.tabla?.find((f: { id: string }) => f.id === d.mi_id)
      if (yo) setPuntaje({ puesto: yo.puesto, de: d.tabla.length, puntos: d.mios.map((x: { puntaje: number }) => x.puntaje) })
    }).catch(() => {})
    fetch('/api/perfil/temporadas').then(r => (r.ok ? r.json() : null))
      .then(d => { if (d?.ok) setTemporadas(d as TemporadasJugador) }).catch(() => {})

    setLoading(false)
  }, [supabase])

  useEffect(() => {
    cargarDatos()
  }, [cargarDatos])

  const guardarPosicion = async () => {
    setSavingPos(true)
    const res = await fetch('/api/perfil', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ posiciones }),
    })
    const data = await res.json()
    if (res.ok) {
      flash('ok', data.mensaje)
      setProfile(p => p ? { ...p, posiciones, posicion: posiciones[0] } : p)
    } else {
      flash('error', data.error)
    }
    setSavingPos(false)
  }

  const guardarNumero = async () => {
    const res = await fetch('/api/perfil', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ numero: numero === '' ? null : Number(numero) }),
    }).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (!res?.ok) { flash('error', data?.error ?? 'No se pudo guardar.'); return }
    flash('ok', 'Número guardado.')
    setProfile(p => p ? { ...p, numero: numero === '' ? null : Number(numero) } : p)
  }

  const guardarUsuario = async () => {
    const username = nuevoUsuario.trim()
    const res = await fetch('/api/perfil', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    }).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (!res?.ok) { flash('error', data?.error ?? 'No se pudo guardar.'); return }
    flash('ok', 'Usuario actualizado.')
    setNuevoUsuario('')
    await cargarDatos()
  }

  const cambiarEmail = async () => {
    if (!newEmail.trim() || newEmail === profile?.email) return
    setSavingEmail(true)
    const { error } = await supabase.auth.updateUser({ email: newEmail.trim().toLowerCase() })
    if (error) {
      flash('error', 'Error: ' + error.message)
    } else {
      setEmailSent(true)
      flash('ok', 'Revisa tu nuevo email para confirmar el cambio.')
    }
    setSavingEmail(false)
  }

  const cambiarPassword = async () => {
    if (newPass.length < 8) { flash('error', 'Mínimo 8 caracteres.'); return }
    if (newPass !== confirmPass) { flash('error', 'Las contraseñas no coinciden.'); return }
    setSavingPass(true)
    const { error } = await supabase.auth.updateUser({ password: newPass })
    if (error) {
      flash('error', 'Error: ' + error.message)
    } else {
      flash('ok', 'Contraseña actualizada.')
      setNewPass('')
      setConfirmPass('')
    }
    setSavingPass(false)
  }

  /**
   * Elegir el archivo solo abre el recortador. Antes se subía directo y el
   * avatar se recortaba al centro por su cuenta: si la persona salía a un
   * lado de la foto, el círculo le cortaba media cara. Ahora ve la guía
   * redonda y encuadra ella.
   */
  const elegirAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''   // permite reelegir la misma tras cancelar
    if (!file || !yo) return
    if (!file.type.startsWith('image/')) { flash('error', 'Solo se permiten imágenes.'); return }
    if (file.size > 20 * 1024 * 1024) { flash('error', 'Máximo 20 MB.'); return }
    setAvatarPorRecortar(file)
  }

  /**
   * Abre el recortador con la foto que YA está subida.
   *
   * Se baja con `fetch` y no pintando la <img> en el canvas: una imagen de
   * otro origen lo contamina y `toBlob` revienta. El bucket es público y
   * responde con CORS abierto. `cache: 'reload'` salta la caché del
   * navegador y del service worker, que si no devolverían la copia vieja.
   */
  const reencuadrarMiFoto = async (url: string) => {
    setUploadingAvatar(true)
    setAvatarStatus('Abriendo...')
    try {
      const r = await fetch(url, { cache: 'reload' })
      if (!r.ok) throw new Error(String(r.status))
      const blob = await r.blob()
      setAvatarPorRecortar(new File([blob], 'actual.webp', { type: blob.type || 'image/webp' }))
    } catch {
      flash('error', 'No se pudo abrir tu foto. Vuelve a subirla desde el carrete.')
    } finally {
      setUploadingAvatar(false)
      setAvatarStatus('')
    }
  }

  /** Lo que sale del recortador: ya viene cuadrado y a 256 px. */
  const subirAvatar = async (recortado: File) => {
    if (!yo) return
    setAvatarPorRecortar(null)
    setUploadingAvatar(true)

    try {
      // Ya sale del recortador cuadrado, a 256 px y en WebP.
      //
      // Se escribe SOBRE el mismo objeto a propósito, aunque ahora el contenido
      // sea WebP y el nombre diga .png: el navegador tiene permiso de insert y
      // update sobre su propia carpeta, pero NO de delete. Subirlo como
      // `avatar.webp` dejaría el `.png` viejo ocupando espacio para siempre, y
      // con 38 miembros son ~26 MB que nadie podría borrar desde la app. Lo que
      // manda es el content-type, no la extensión; la URL lleva `?t=` para
      // romper la caché, que ya estaba resuelto abajo.
      setAvatarStatus('Subiendo...')
      const ruta = `${yo.perfil.id}/avatar.png`
      const { error: uploadError } = await supabase.storage.from('avatars')
        .upload(ruta, recortado, { upsert: true, contentType: recortado.type })

      if (uploadError) {
        flash('error', 'Error subiendo imagen.')
        return
      }

      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(ruta)
      const res = await fetch('/api/perfil', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatar_url: publicUrl }),
      })
      if (res.ok) {
        const busted = `${publicUrl}?t=${Date.now()}`
        setProfile(p => p ? { ...p, avatar_url: busted } : p)
        flash('ok', 'Foto actualizada')
      } else {
        flash('error', 'Error guardando la foto.')
      }
    } catch (err) {
      console.error('Avatar upload error:', err)
      flash('error', 'Error procesando la imagen. Intenta de nuevo.')
    } finally {
      setAvatarStatus('')
      setUploadingAvatar(false)
    }
  }

  if (fallo) return <ErrorReintentar />

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
      <LoadingSpinner text="Cargando..." />
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', paddingBottom: 80 }}>
      <nav style={{ borderBottom: '1px solid var(--border)', padding: '16px 0' }}>
        <div className="container" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <h1 className="display" style={{ fontSize: 26, lineHeight: 1.2 }}>Yo</h1>
        </div>
      </nav>

      <div className="container" style={{ paddingTop: 20, maxWidth: 480 }}>
        <Aviso texto={mensaje?.texto ?? ''} error={mensaje?.tipo === 'error'} onCerrar={() => setMensaje(null)} />

        {/* Carné */}
        <div className="voltea brillo" style={{ position: 'relative', background: 'var(--text)', color: 'var(--nav)', borderRadius: 26, overflow: 'hidden', marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '18px 20px 0', fontWeight: 700 }}>
            <span>{club.nombre}</span>
            {profile?.created_at && <span style={{ whiteSpace: 'nowrap' }}>Desde {new Date(profile.created_at).getFullYear()}</span>}
          </div>
          {conRating && (
            <div style={{ padding: '22px 20px 16px' }}>
              <div style={{ fontSize: 'min(34vw, 138px)', lineHeight: 0.95, fontWeight: 800, fontStretch: '112%', letterSpacing: '-0.06em', marginLeft: -6 }}><Numero valor={profile?.habilidad ?? BASE_RATING} desde={1} formato={formatRating} /></div>
              <div style={{ fontWeight: 600, fontSize: 15, marginTop: 10 }}>
                {ratingTierStyle(profile?.habilidad ?? BASE_RATING, club?.tiers).label}{puntaje && `, puesto ${puntaje.puesto} de ${puntaje.de}`}
              </div>
            </div>
          )}
          <div style={{ background: 'var(--primary)', color: 'var(--on-primary)', marginTop: conRating ? 0 : 18, padding: '16px 20px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: 24, fontWeight: 800, fontStretch: '115%', overflowWrap: 'anywhere' }}>{profile?.username}</h2>
              <div style={{ fontWeight: 600, fontSize: 15, textTransform: 'capitalize' }}>
                {(profile?.posiciones?.length ? profile.posiciones : [profile?.posicion ?? 'cualquiera']).join(', ')}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
              {/* El número de camiseta, grande como en la espalda: con foto, el
                  avatar no lo muestra. */}
              {dorsal && (
                <div aria-label={`Camiseta número ${dorsal}`} style={{ textAlign: 'center' }}>
                  <div aria-hidden style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.75 }}>Camiseta</div>
                  <div aria-hidden style={{ fontSize: 44, fontWeight: 800, fontStretch: '115%', lineHeight: 1, letterSpacing: '-0.04em' }}>{dorsal}</div>
                </div>
              )}
              {/* Sin foto, el avatar mostraría el número otra vez: ahí va la inicial. */}
              <PlayerAvatar url={profile?.avatar_url ?? null} username={dorsal ? (profile?.username ?? '').replace(/\d+$/, '') : (profile?.username ?? '')} numero={null} size={64} borderColor="transparent" />
            </div>
          </div>
        </div>

        {esteAnio && <div style={{ color: 'var(--text-muted)', fontSize: 14, fontWeight: 600, marginBottom: 6 }}>Temporada {esteAnio.anio}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(72px, 1fr))', gap: 8, marginBottom: 28 }}>
          {([[esteAnio?.jugados, 'Partidos'], [esteAnio?.ganados, 'Ganados'], ...(conGoles ? [[esteAnio?.goles, 'Goles'], [esteAnio?.asistencias, 'Pases de gol']] as const : []), ...(conVotacion ? [[esteAnio?.premios, 'Premios'] as const] : [])] as const).map(([n, texto]) => (
            <div key={texto}>
              <div className="titulo">{n == null ? '—' : <Numero valor={n} />}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 15 }}>{texto}</div>
            </div>
          ))}
        </div>

        {conRating && puntaje && <Tendencia puntos={puntaje.puntos} />}

        {conVotacion && esteAnio && esteAnio.premios_detalle.length > 0 && (
          <div style={{ marginBottom: 28 }}>
            <h2 className="subtitulo" style={{ marginBottom: 12 }}>Tus premios de {esteAnio.anio}</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {esteAnio.premios_detalle.map(b => (
                <div key={b.badge_id} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-card)', borderRadius: 22, padding: '8px 14px', fontSize: 15 }}>
                  <span style={{ fontSize: 18 }}>{b.emoji}</span>{b.nombre}
                  {b.veces > 1 && <strong style={{ color: 'var(--amber)' }}>×{b.veces}</strong>}
                </div>
              ))}
            </div>
          </div>
        )}

        {temporadas && <AniosJugador t={temporadas} conGoles={conGoles} conVotacion={conVotacion} conRating={conRating} />}

        {esAdmin && (
          <Link href="/admin" className="fila" style={{ borderTop: '1px solid var(--border)', fontWeight: 600 }}>
            <CuadroIcono n="ajustes" />Panel del club<span aria-hidden style={{ marginLeft: 'auto' }}>→</span>
          </Link>
        )}

        <Link href="/ayuda" className="fila" style={{ borderTop: '1px solid var(--border)', fontWeight: 600 }}>
          <CuadroIcono n="balon" />Cómo funciona la app<span aria-hidden style={{ marginLeft: 'auto' }}>→</span>
        </Link>

        <Section title="Mi foto" icono="camara" abierto={!profile?.avatar_url}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <label style={{ cursor: uploadingAvatar ? 'not-allowed' : 'pointer' }}>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={elegirAvatar} disabled={uploadingAvatar} style={{ display: 'none' }} />
              <span className="btn btn-ghost" style={{ opacity: uploadingAvatar ? 0.5 : 1 }}>
                {uploadingAvatar ? (avatarStatus || 'Procesando...') : 'Cambiar foto'}
              </span>
            </label>
            {/* Reencuadrar la que ya está, sin volver a buscarla en el carrete. */}
            {profile?.avatar_url && (
              <button onClick={() => reencuadrarMiFoto(profile.avatar_url!)} disabled={uploadingAvatar} className="btn btn-ghost">Reencuadrar</button>
            )}
          </div>
        </Section>

        {esAdmin && (
          <Section title="Mi ausencia" icono="avion">
            <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: 12 }}>
              ¿De viaje o lesionado? Mientras estés ausente {moduloActivo(club.settings, 'usar_rating') ? 'no pierdes puntaje por no inscribirte ni' : 'no'} te llegan avisos.
              No puedes inscribirte hasta quitarla, y si juegas, el partido cuenta normal.
            </div>
            {ausenteActiva ? (
              <>
                <div className="mono" style={{ fontSize: 13, color: 'var(--info)', marginBottom: 12 }}>
                  <Icono n="avion" /> Ausente hasta el {fechaLarga(profile!.ausente_hasta!)}
                </div>
                <button
                  onClick={() => guardarAusencia('')}
                  disabled={savingAusencia}
                  className="btn btn-ghost"
                  style={{ fontSize: 15 }}
                >
                  {savingAusencia ? '...' : 'Ya volví — quitar ausencia'}
                </button>
              </>
            ) : null}
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginTop: ausenteActiva ? 16 : 0 }}>
              <div style={{ flex: 1, minWidth: 160 }}>
                <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginBottom: 4 }}>
                  {ausenteActiva ? 'Cambiar fecha de regreso' : 'Ausente hasta'}
                </div>
                <input
                  type="date"
                  value={ausenciaHasta}
                  min={hoy}
                  max={fechaColombia(new Date(Date.now() + AUSENCIA_MAX_DIAS * 86400000))}
                  onChange={e => setAusenciaHasta(e.target.value)}
                />
              </div>
              <button
                onClick={() => guardarAusencia(ausenciaHasta)}
                disabled={!ausenciaHasta || savingAusencia}
                className="btn btn-primary"
                style={{ padding: '10px 18px', opacity: ausenciaHasta ? 1 : 0.4 }}
              >
                {savingAusencia ? '...' : 'Guardar'}
              </button>
            </div>
          </Section>
        )}

        {/* Positions (up to 2) */}
        {moduloActivo(club.settings, 'usar_invitados') && (
          <Section title="Mis invitados guardados" icono="personas">
            <InvitadosGuardados />
          </Section>
        )}

        <Section title="Mi número" icono="camiseta">
          <div style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 10 }}>El de tu camiseta. Sale en la cancha y en las listas cuando no tienes foto.</div>
          <div style={{ display: 'flex', gap: 10 }}>
            <input inputMode="numeric" maxLength={2} value={numero} onChange={e => setNumero(e.target.value.replace(/\D/g, ''))} placeholder={numeroDeUsername(profile?.username) ? `${numeroDeUsername(profile?.username)} (el de tu usuario)` : 'Sin número'} aria-label="Número de camiseta" style={{ flex: 1, minWidth: 0 }} />
            <button onClick={guardarNumero} disabled={numero === String(profile?.numero ?? '')} className="btn btn-ghost">Guardar</button>
          </div>
        </Section>

        <Section title="Mis posiciones" icono="cancha">
          <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 10 }}>
            Elige hasta 2 posiciones.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 8, marginBottom: 14 }}>
            {POSICIONES.map(p => {
              const sel = posiciones.includes(p)
              return (
                <button
                  key={p}
                  onClick={() => togglePos(p)}
                  aria-pressed={sel}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                    padding: '10px 4px', borderRadius: 10, cursor: 'pointer',
                    background: sel ? 'var(--primary-soft)' : 'transparent',
                    border: `1px solid ${sel ? 'var(--primary-line)' : 'var(--border)'}`,
                    color: sel ? 'var(--primary)' : 'var(--text-muted)',
                    transition: 'all 0.15s',
                  }}
                >
                  <Icono n={POSICION_ICONO[p]} size={24} />
                  <span className="mono" style={{ fontSize: 13, textTransform: 'capitalize' }}>{p}</span>
                </button>
              )
            })}
          </div>
          <button
            onClick={guardarPosicion}
            disabled={savingPos || posiciones.length === 0 || posiciones.join(',') === (profile?.posiciones?.join(',') ?? profile?.posicion ?? '')}
            className="btn btn-ghost"
            style={{ fontSize: 15 }}
          >
            {savingPos ? 'Guardando...' : 'Guardar posiciones'}
          </button>
        </Section>

        {club.settings?.usuarios_pueden_cambiar_username === true && (
          <Section title="Mi usuario" icono="persona">
            <input value={nuevoUsuario} onChange={e => setNuevoUsuario(e.target.value)} placeholder={profile?.username} aria-label="Usuario nuevo" maxLength={30} autoCapitalize="none" autoCorrect="off" style={{ marginBottom: 10 }} />
            <button onClick={guardarUsuario} disabled={nuevoUsuario.trim().length < 3} className="btn btn-ghost">Cambiar usuario</button>
          </Section>
        )}

        {/* Email */}
        <Section title="Correo" icono="correo">
          <input type="email" value={newEmail} onChange={e => { setNewEmail(e.target.value); setEmailSent(false) }} placeholder="tu@email.com" />
          {emailSent
            ? <div className="mono" style={{ fontSize: 13, color: 'var(--amber)', marginTop: 8 }}><Icono n="correo" /> Revisa tu bandeja para confirmar.</div>
            : <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 6 }}>Se enviará un correo de verificación al nuevo email.</div>
          }
          <button onClick={cambiarEmail} disabled={savingEmail || !newEmail.trim() || newEmail.trim() === profile?.email || emailSent} className="btn btn-ghost" style={{ marginTop: 12, fontSize: 15 }}>
            {savingEmail ? 'Enviando...' : 'Cambiar email'}
          </button>
        </Section>

        {/* Password */}
        <Section title="Contraseña" icono="escudo">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input type="password" value={newPass} onChange={e => setNewPass(e.target.value)} placeholder="Nueva contraseña (mín. 8)" autoComplete="new-password" />
            <input type="password" value={confirmPass} onChange={e => setConfirmPass(e.target.value)} placeholder="Confirmar contraseña" autoComplete="new-password" />
          </div>
          <button onClick={cambiarPassword} disabled={savingPass || !newPass || !confirmPass} className="btn btn-ghost" style={{ marginTop: 12, fontSize: 15 }}>
            {savingPass ? 'Guardando...' : 'Cambiar contraseña'}
          </button>
        </Section>

        {yo && yo.clubes.length > 1 && (
          <Link href="/clubes" className="btn btn-ghost" style={filaEnlace}>Cambiar de club</Link>
        )}
        {yo?.operador && (
          <Link href="/plataforma" className="btn btn-ghost" style={filaEnlace}>Plataforma</Link>
        )}

        {/* Cerrar sesión vive acá y no en la barra del inicio: allá quedaba
            pegado al avatar y un toque fallido sacaba a la persona de la app.
            Se usa poco, y quien lo busca lo busca en su perfil. */}
        <button
          onClick={salir}
          className="btn btn-ghost"
          style={{ width: '100%', minHeight: 44, marginTop: 24, color: 'var(--text-muted)' }}
        >
          Cerrar sesión
        </button>
      </div>

      {/* Guía redonda: lo que se ve dentro del círculo es exactamente lo que
          queda. Sin esto el recorte era al centro y a quien saliera a un lado
          de la foto le cortaba media cara. */}
      {avatarPorRecortar && (
        <RecorteFotoModal
          archivo={avatarPorRecortar}
          aspecto={1}
          redondo
          titulo="Encuadrar tu foto"
          ayuda="Centra tu cara dentro del círculo. Arrastra para mover y pellizca o usa la barra para acercar."
          procesar={recortarAvatar}
          onCancelar={() => setAvatarPorRecortar(null)}
          onListo={subirAvatar}
        />
      )}
    </div>
  )
}
