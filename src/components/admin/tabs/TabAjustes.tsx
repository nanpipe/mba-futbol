'use client'

import { useClub, refrescarClub } from '@/hooks/useClub'
import { FONDO_CONFIG } from '@/lib/fondoConfig'
import { MODULOS, moduloActivo, type ModuloKey } from '@/lib/modulos'
import { MBAFC_CLUB_ID } from '@/lib/club'
import { useState, useCallback, useEffect } from 'react'
import { ToggleSwitch } from '@/components/admin/ToggleSwitch'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { Card } from '@/components/Card'
import { SectionHeader } from '@/components/SectionHeader'
import { ButtonGroup } from '@/components/ButtonGroup'
import { GAME_CONFIG } from '@/lib/gameConfig'
import { RECO_CONFIG, THUMBS_CONFIG, CASTIGO_NO_VOTAR_KEY, CASTIGO_DESDE_KEY } from '@/lib/reconocimientos'
import { FALTAS_CONFIG } from '@/lib/faltas'
import { NOTIF_EVENTS } from '@/lib/notifications'
import { BadgesEditor, TiersEditor } from '@/components/admin/RatingConfigEditor'
import { DEFAULT_BADGES, type Badge } from '@/lib/categorias'
import { DEFAULT_TIERS, type TierConfig } from '@/lib/tier'
import { ColoresClub } from '@/components/admin/ColoresClub'
import { parseTema, type Tema } from '@/lib/tema'

const CLUB_TOGGLES = [
  { key: 'usuarios_pueden_cambiar_username', label: 'Jugadores editan su usuario',  desc: 'Permite cambiar el nombre de usuario desde el perfil' },
  { key: 'wrapped_publico',                  label: 'Wrapped para todos',       desc: 'El resumen del año. Apagado, solo lo ven los admins (para revisarlo antes de soltarlo)' },
] as const

const CLUB_TEXT_FIELDS = [
  { key: 'club_nombre', label: 'Nombre del club', placeholder: 'Nombre del club', max: 40 },
  { key: 'club_ciudad', label: 'Ciudad',           placeholder: 'Ciudad',          max: 60 },
] as const

// Días/horarios de partido se derivan de los partidos reales, no se configuran como texto.
const HORARIOS_FIELDS = [
  { key: 'hora_promo_invitados', label: 'Hora promoción invitados', placeholder: '2:00 PM' },
] as const

// Settings are grouped into sub-tabs — as one column the page scrolls forever.
// Ordered by how often they're touched; diagnostics (admin plumbing) last.
type SubTab = 'club' | 'puntaje' | 'notificaciones' | 'diagnostico'

const SUB_TABS: { id: SubTab; label: string; icon: string }[] = [
  { id: 'club',           label: 'Club',      icon: '⚽' },
  { id: 'puntaje',        label: 'Puntaje',   icon: '⭐' },
  { id: 'notificaciones', label: 'Notifs',    icon: '🔔' },
  { id: 'diagnostico',    label: 'Diagnóstico', icon: '🔬' },
]

/**
 * A sub-tab's group of cards. Hidden with `display:none` rather than unmounted,
 * so unsaved text and test results survive switching tabs.
 */
function Group({ show, children }: { show: boolean; children: React.ReactNode }) {
  return (
    <div style={{ display: show ? 'flex' : 'none', flexDirection: 'column', gap: 24 }}>
      {children}
    </div>
  )
}

interface Props {
  active: boolean
  /** Superadmin sees + edits the game configuration section */
  isSuperAdmin?: boolean
}

export function TabAjustes({ active, isSuperAdmin = false }: Props) {
  const [settings, setSettings] = useState<Record<string, boolean | string>>({
    notif_apertura: true,
    notif_recordatorio: true,
    notif_cupos: true,
    notif_invitados: true,
    usuarios_pueden_cambiar_username: false,
    // Apagado si nunca se guardó: el toggle pinta "prendido" todo lo que no
    // sea false, y el Wrapped arranca cerrado.
    wrapped_publico: false,
  })
  const [sub, setSub] = useState<SubTab>('club')
  const [badges, setBadges] = useState<Badge[]>(DEFAULT_BADGES)
  const [tiers, setTiers] = useState<TierConfig[]>(DEFAULT_TIERS)
  // null hasta que llega del servidor: el editor no se monta con un tema
  // supuesto que después cambie debajo de quien lo está mirando.
  const [tema, setTema] = useState<Tema | null>(null)
  const [settingsLoading, setSettingsLoading] = useState(false)
  const [savingText, setSavingText] = useState<string | null>(null)
  const [testEmailAddr, setTestEmailAddr] = useState('')
  const [testEmailSending, setTestEmailSending] = useState(false)
  const [testEmailResult, setTestEmailResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [notifPruebaSending, setNotifPruebaSending] = useState(false)
  const [notifPruebaResult, setNotifPruebaResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [mudanzaSending, setMudanzaSending] = useState(false)
  const [mudanzaResult, setMudanzaResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [cronSending, setCronSending] = useState(false)
  const [cronResult, setCronResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [recalculando, setRecalculando] = useState(false)
  const [recalculoResult, setRecalculoResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [avatarsRunning, setAvatarsRunning] = useState(false)
  const [avatarsResult, setAvatarsResult] = useState<{ ok: boolean; msg: string } | null>(null)

  /**
   * Recomprime los avatares que ya estaban subidos.
   *
   * La compresión la hace ESTE navegador, con la misma `comprimirAvatar` que
   * usa el perfil: en el servidor no hay canvas, y una segunda implementación
   * del redimensionado se separaría de la primera al primer cambio. El
   * servidor solo valida y escribe con la service key, que es lo único que el
   * navegador no puede hacer sobre la carpeta de otra persona.
   *
   * De a uno y no en paralelo: son 38 descargas y 38 subidas desde un celular,
   * y saturar la conexión solo haría que fallen unos cuantos. Es reanudable
   * por naturaleza — volver a darle salta los que ya están listos.
   */
  const recomprimirAvatares = async () => {
    setAvatarsRunning(true)
    setAvatarsResult({ ok: true, msg: 'Buscando avatares…' })
    try {
      const { comprimirAvatar, necesitaRecompresion } = await import('@/lib/imagen')
      const res = await fetch('/api/admin?accion=avatares')
      const d = await res.json()
      if (!res.ok) { setAvatarsResult({ ok: false, msg: d.error ?? 'No se pudo leer la lista' }); return }

      const jugadores = (d.jugadores ?? []) as { id: string; username: string; avatar_url: string }[]
      let hechos = 0, saltados = 0, antes = 0, despues = 0
      const fallos: string[] = []

      for (let i = 0; i < jugadores.length; i++) {
        const j = jugadores[i]
        setAvatarsResult({ ok: true, msg: `Procesando ${i + 1} de ${jugadores.length}… (${j.username})` })
        try {
          // `cache: 'reload'` salta la caché del navegador y del service
          // worker: si no, se recomprimiría la copia vieja una y otra vez.
          const r = await fetch(j.avatar_url, { cache: 'reload' })
          if (!r.ok) throw new Error(String(r.status))
          const original = await r.blob()
          if (!necesitaRecompresion(original.size, original.type)) { saltados++; continue }

          const nuevo = await comprimirAvatar(original)
          // Si el resultado no es más chico, dejarlo como está: reencodar es
          // con pérdida y no tiene sentido pagarla sin ganar nada.
          if (nuevo.blob.size >= original.size) { saltados++; continue }

          const form = new FormData()
          form.append('player_id', j.id)
          form.append('file', nuevo.blob, 'avatar.webp')
          const up = await fetch('/api/admin/avatar', { method: 'POST', body: form })
          if (!up.ok) {
            const e = await up.json().catch(() => ({}))
            throw new Error(e.error ?? String(up.status))
          }
          antes += original.size; despues += nuevo.blob.size; hechos++
        } catch (e) {
          fallos.push(`${j.username}: ${e instanceof Error ? e.message : 'error'}`)
        }
      }

      const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`
      const resumen = [
        `${hechos} recomprimidos, ${saltados} ya estaban bien.`,
        hechos > 0 ? `${kb(antes)} → ${kb(despues)} (${(antes / despues).toFixed(1)}× menos)` : '',
        fallos.length ? `\nNo se pudo con ${fallos.length}:\n${fallos.join('\n')}` : '',
        '\nVuelve a darle cuando quieras: salta los que ya están listos.',
      ].filter(Boolean).join('\n')
      setAvatarsResult({ ok: fallos.length === 0, msg: resumen })
    } catch (e) {
      setAvatarsResult({ ok: false, msg: e instanceof Error ? e.message : 'Error inesperado' })
    } finally {
      setAvatarsRunning(false)
    }
  }

  const cargarSettings = useCallback(async () => {
    setSettingsLoading(true)
    const res = await fetch('/api/admin?accion=settings')
    if (res.ok) {
      const json = await res.json()
      setSettings(prev => ({ ...prev, ...(json.settings ?? {}) }))
      if (Array.isArray(json.badges) && json.badges.length) setBadges(json.badges)
      if (Array.isArray(json.tiers) && json.tiers.length) setTiers(json.tiers)
      setTema(parseTema(json.tema))
    }
    setSettingsLoading(false)
  }, [])

  useEffect(() => {
    if (active) cargarSettings()
  }, [active, cargarSettings])

  // Resolve a channel toggle: stored value if present, else the event default.
  const chanOn = (key: string, def: boolean) => {
    const v = settings[key]
    if (v === true || v === false) return v
    if (v === 'true') return true
    if (v === 'false') return false
    return def
  }

  const club = useClub()
  const on = (k: ModuloKey) => moduloActivo(settings, k)
  const [aviso, setAviso] = useState<{ ok: boolean; msg: string } | null>(null)

  /** Los canales de avisos de una función apagada no se muestran. */
  const MODULO_DE_AVISO: Record<string, ModuloKey> = {
    evaluaciones: 'usar_votacion', recordatorio_votar: 'usar_votacion',
    badge_removido: 'usar_votacion', invitado: 'usar_invitados',
  }

  const cambiarModulo = async (key: ModuloKey, value: boolean) => {
    setSettings(prev => ({ ...prev, [key]: value }))
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'guardar_setting', key, value }),
    }).catch(() => null)
    if (!res?.ok) {
      setSettings(prev => ({ ...prev, [key]: !value }))
      setAviso({ ok: false, msg: 'No se pudo guardar. Intenta de nuevo.' })
      return
    }
    setAviso(null)
    refrescarClub()
  }

  const toggleSetting = async (key: string, value: boolean) => {
    setSettings(prev => ({ ...prev, [key]: value }))
    await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'guardar_setting', key, value }),
    })
  }

  const guardarTexto = async (key: string, value: string) => {
    setSavingText(key)
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'guardar_setting', key, value }),
    }).catch(() => null)
    if (key === 'club_nombre' || key === 'club_ciudad') {
      const data = await res?.json().catch(() => null)
      setAviso({ ok: !!res?.ok, msg: data?.mensaje ?? data?.error ?? 'No se pudo guardar.' })
      if (res?.ok) refrescarClub()
    }
    setSavingText(null)
  }

  const enviarEmailPrueba = async () => {
    if (!testEmailAddr) return
    setTestEmailSending(true)
    setTestEmailResult(null)
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'enviar_email_prueba', email: testEmailAddr }),
    })
    const data = await res.json()
    setTestEmailResult({ ok: res.ok, msg: data.mensaje ?? data.error ?? 'Error desconocido' })
    setTestEmailSending(false)
  }

  const enviarNotifPrueba = async () => {
    setNotifPruebaSending(true)
    setNotifPruebaResult(null)
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'enviar_notif_prueba' }),
    })
    const data = await res.json()
    if (res.ok) {
      const msg = `Push: ${data.pushOk ?? 0} ok / ${data.pushFail ?? 0} fail (${data.subsTotal ?? 0} subs) · Email: ${data.emailOk ? 'ok' : data.emailError ?? 'error'}`
      setNotifPruebaResult({ ok: true, msg })
    } else {
      setNotifPruebaResult({ ok: false, msg: data.error ?? 'Error desconocido' })
    }
    setNotifPruebaSending(false)
  }

  // Va por lotes: el historial completo son cientos de consultas y la función se
  // cortaría por tiempo en una sola llamada. Cada respuesta dice desde qué fecha
  // sigue; null significa que terminó.
  const recalcular = async () => {
    if (!window.confirm(
      'Reconstruir el rating de TODO el club desde cero, con las reglas de hoy.\n\n' +
      'Los números van a cambiar. Es seguro repetirlo si algo falla.\n\n¿Seguir?'
    )) return
    setRecalculando(true)
    setRecalculoResult(null)

    type Snap = { username: string; rating: number }
    type Lote = {
      partidos_procesados: number
      partidos_saltados: { fecha: string; razon: string }[]
      siguiente_fecha: string | null
      antes?: Snap[]
      despues?: Snap[]
      reseteados_a_base?: string[]
    }

    let antes: Snap[] = []
    let despues: Snap[] = []
    let reseteados: string[] = []
    let procesados = 0
    const saltados: { fecha: string; razon: string }[] = []
    let cursor: string | null = null
    let primera = true

    // Cota de seguridad: si algo hiciera que el cursor no avance, no dar vueltas
    // para siempre contra la API.
    for (let vuelta = 0; vuelta < 200; vuelta++) {
      const res: Response = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'recalcular_ratings', reiniciar: primera, desde_fecha: cursor }),
      })
      const d = await res.json()
      if (!res.ok) {
        setRecalculoResult({
          ok: false,
          msg: `${d.error ?? 'Error desconocido'}${procesados ? `\n\nAlcanzó a replayar ${procesados} partidos antes de cortarse.` : ''}`,
        })
        setRecalculando(false)
        return
      }
      const lote = d as Lote
      if (primera) {
        antes = lote.antes ?? []
        reseteados = lote.reseteados_a_base ?? []
        primera = false
      }
      procesados += lote.partidos_procesados
      saltados.push(...lote.partidos_saltados)
      setRecalculoResult({ ok: true, msg: `Replayando… ${procesados} partidos` })

      if (lote.siguiente_fecha === null) { despues = lote.despues ?? []; break }
      cursor = lote.siguiente_fecha
    }

    // El diff es lo único que importa de verdad acá.
    const antesPorNombre = new Map(antes.map(a => [a.username, a.rating]))
    const cambios = despues
      .map(d => ({ username: d.username, antes: antesPorNombre.get(d.username) ?? 3, despues: d.rating }))
      .filter(c => c.antes !== c.despues)
      .map(c => ({ ...c, delta: Math.round((c.despues - c.antes) * 1000) / 1000 }))
      .sort((a, b) => b.delta - a.delta)

    const lineas = cambios.slice(0, 15)
      .map(c => `  ${c.username}: ${c.antes.toFixed(2)} → ${c.despues.toFixed(2)}  (${c.delta > 0 ? '+' : ''}${c.delta.toFixed(3)})`)
      .join('\n')
    const resto = cambios.length > 15 ? `\n  …y ${cambios.length - 15} más` : ''
    const razones = saltados.length
      ? `\n\nPartidos sin calificar (${saltados.length}): ${[...new Set(saltados.map(s => s.razon))].join(', ')}`
      : ''
    const reset = reseteados.length
      ? `\n\nEn 3.00 por estar baneados o sin aprobar: ${reseteados.join(', ')}`
      : ''

    setRecalculoResult({
      ok: true,
      msg: `${procesados} partidos replayados. ${cambios.length} de ${despues.length} jugadores cambiaron.\n\n${lineas}${resto}${razones}${reset}`,
    })
    setRecalculando(false)
  }

  const avisarMudanza = async () => {
    if (!window.confirm('Se enviará un correo a todos los que no estén suspendidos, con la dirección nueva y los pasos para instalar la app. ¿Enviar?')) return
    setMudanzaSending(true)
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'aviso_mudanza' }),
      })
      const data = await res.json()
      setMudanzaResult({ ok: res.ok, msg: data.mensaje ?? data.error ?? 'Error desconocido' })
    } catch {
      setMudanzaResult({ ok: false, msg: 'Sin respuesta del servidor. Mira en Log si se envió antes de repetir.' })
    }
    setMudanzaSending(false)
  }

  const dispararCron = async () => {
    setCronSending(true)
    setCronResult(null)
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'disparar_cron' }),
    })
    const data = await res.json()
    if (res.ok) {
      setCronResult({ ok: data.ok ?? false, msg: data.ok ? 'Las notificaciones pendientes se procesaron.' : 'El cron respondió con error.' })
    } else {
      setCronResult({ ok: false, msg: data.error ?? 'Error desconocido' })
    }
    setCronSending(false)
  }

  return (
    <div id="tab-ajustes" className="fade-in">
      <SectionHeader title="CONFIGURACIÓN" color="var(--text-muted)" />

      {settingsLoading ? (
        <LoadingSpinner />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 560 }}>

          {/* Sub-tab bar */}
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', borderBottom: '1px solid var(--border)' }}>
            {SUB_TABS.map(({ id, label, icon }) => (
              <button
                key={id}
                onClick={() => setSub(id)}
                className="mono"
                style={{
                  padding: '9px 14px', background: 'none', border: 'none', cursor: 'pointer',
                  fontSize: 12, letterSpacing: '0.06em',
                  color: sub === id ? 'var(--text)' : 'var(--text-muted)',
                  borderBottom: sub === id ? '2px solid var(--primary)' : '2px solid transparent',
                  marginBottom: -1, whiteSpace: 'nowrap',
                }}
              >
                {icon} {label}
              </button>
            ))}
          </div>

          {/* ── Notificaciones ── */}
          <Group show={sub === 'notificaciones'}>
          {/* Correo de mudanza — superadmin, solo MBA: es el único que tuvo la dirección vieja */}
          {isSuperAdmin && club.id === MBAFC_CLUB_ID && (
            <Card padding="20px 24px">
              <SectionHeader title="AVISAR EL CAMBIO DE DIRECCIÓN" icon="✉️" color="var(--mini)" />
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 14, lineHeight: 1.6 }}>
                Manda un correo a todos los que no estén suspendidos, con la dirección
                nueva y los pasos para instalar la app. A nadie le llega dos veces.
              </div>
              <button
                onClick={avisarMudanza}
                disabled={mudanzaSending}
                className="btn"
                style={{ fontSize: 12, borderColor: 'var(--mini)', color: 'var(--mini)' }}
              >
                {mudanzaSending ? 'Enviando...' : '✉️ Enviar el correo'}
              </button>
              {mudanzaResult && (
                <div role="status" className="mono" style={{ fontSize: 12, marginTop: 12, lineHeight: 1.7, color: mudanzaResult.ok ? 'var(--pos)' : 'var(--red)' }}>
                  {mudanzaResult.msg}
                </div>
              )}
            </Card>
          )}


          {/* Notification channels — per-event email/push matrix */}
          <Card padding="20px 24px">
            <SectionHeader title="NOTIFICACIONES" icon="🔔" color="var(--amber)" />
            <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 14, lineHeight: 1.6 }}>
              Elige canal por evento. El email de alertas de admin viene apagado para no saturar — actívalo si lo quieres.
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 6, borderBottom: '1px solid var(--border)' }}>
                <div style={{ flex: 1 }} />
                <div className="mono" style={{ width: 44, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>📧</div>
                <div className="mono" style={{ width: 44, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>🔔</div>
              </div>
              {NOTIF_EVENTS.filter(ev => !MODULO_DE_AVISO[ev.key] || on(MODULO_DE_AVISO[ev.key])).map(ev => {
                const emailOn = chanOn(ev.emailKey, ev.emailDefault)
                const pushOn = chanOn(ev.pushKey, ev.pushDefault)
                return (
                  <div key={ev.key} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{ev.label}</div>
                      <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 1 }}>{ev.desc}</div>
                    </div>
                    <div style={{ width: 44, display: 'flex', justifyContent: 'center' }}>
                      <ToggleSwitch checked={emailOn} onChange={v => toggleSetting(ev.emailKey, v)} />
                    </div>
                    <div style={{ width: 44, display: 'flex', justifyContent: 'center' }}>
                      <ToggleSwitch checked={pushOn} onChange={v => toggleSetting(ev.pushKey, v)} />
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>

          </Group>

          {/* ── Club ── */}
          <Group show={sub === 'club'}>

          {isSuperAdmin && (
            <Card padding="20px 24px">
              <SectionHeader title="MÓDULOS" icon="🧩" color="var(--primary)" />
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 14, lineHeight: 1.6 }}>
                Lo que apagues desaparece de la app. No se borra nada de lo guardado.
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {MODULOS.map(m => (
                  <div key={m.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>{m.nombre}</div>
                      <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{m.descripcion}</div>
                    </div>
                    <ToggleSwitch checked={on(m.key)} onChange={v => cambiarModulo(m.key, v)} />
                  </div>
                ))}
              </div>
            </Card>
          )}

          {aviso && (
            <div className="mono" role="status" style={{ fontSize: 12, lineHeight: 1.6, color: aviso.ok ? 'var(--pos)' : 'var(--red)' }}>
              {aviso.msg}
            </div>
          )}

          {/* Club settings */}
          <Card padding="20px 24px">
            <SectionHeader title="CONFIGURACIÓN DEL CLUB" icon="⚽" color="var(--primary)" />

            {/* Text fields */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 24 }}>
              {CLUB_TEXT_FIELDS.map(({ key, label, placeholder, max }) => (
                <div key={key}>
                  <label className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.1em', display: 'block', marginBottom: 6 }}>
                    {label}
                    {savingText === key && <span style={{ marginLeft: 8, color: 'var(--text-dim)' }}>guardando...</span>}
                  </label>
                  <input
                    type="text"
                    maxLength={max}
                    disabled={!isSuperAdmin}
                    value={(settings[key] as string) ?? ''}
                    placeholder={placeholder}
                    onChange={e => setSettings(prev => ({ ...prev, [key]: e.target.value }))}
                    onBlur={e => guardarTexto(key, e.target.value)}
                  />
                </div>
              ))}
            </div>

            {/* Divider */}
            <div style={{ borderTop: '1px solid var(--border)', marginBottom: 20 }} />

            {/* Toggle fields */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {CLUB_TOGGLES.filter(t => t.key !== 'wrapped_publico' || on('usar_wrapped')).map(({ key, label, desc }) => (
                <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 500 }}>{key === 'wrapped_publico' && club.id === MBAFC_CLUB_ID ? 'MBA Wrapped para todos' : label}</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{desc}</div>
                  </div>
                  <ToggleSwitch
                    checked={settings[key] !== false}
                    onChange={v => toggleSetting(key, v)}
                  />
                </div>
              ))}
            </div>
          </Card>

          {/* Horarios y días */}
          {on('usar_invitados') && <Card padding="20px 24px">
            <SectionHeader title="INVITADOS" icon="🎟️" color="var(--amber)" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {HORARIOS_FIELDS.map(({ key, label, placeholder }) => (
                <div key={key}>
                  <label className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.1em', display: 'block', marginBottom: 6 }}>
                    {label}
                    {savingText === key && <span style={{ marginLeft: 8, color: 'var(--text-dim)' }}>guardando...</span>}
                  </label>
                  <input
                    type="text"
                    value={(settings[key] as string) ?? ''}
                    placeholder={placeholder}
                    onChange={e => setSettings(prev => ({ ...prev, [key]: e.target.value }))}
                    onBlur={e => guardarTexto(key, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </Card>}

          {on('usar_fondo') && (
            <Card padding="20px 24px">
              <SectionHeader title="FONDO" icon="💰" color="var(--primary)" />
              {FONDO_CONFIG.map(({ key, label, desc, def }) => (
                <div key={key}>
                  <label className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.1em', display: 'block', marginBottom: 6 }}>
                    {label}
                    {savingText === key && <span style={{ marginLeft: 8, color: 'var(--text-dim)' }}>guardando...</span>}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={(settings[key] as string) ?? ''}
                    placeholder={def}
                    onChange={e => setSettings(prev => ({ ...prev, [key]: e.target.value }))}
                    onBlur={e => guardarTexto(key, e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4, lineHeight: 1.6 }}>{desc}</div>
                </div>
              ))}
            </Card>
          )}

          {isSuperAdmin && tema && (
            <ColoresClub inicial={tema} clubNombre={typeof settings['club_nombre'] === 'string' && settings['club_nombre'] ? settings['club_nombre'] : club.nombre} />
          )}

          {/* Ubicaciones — canchas del club */}
          <Card padding="20px 24px">
            <SectionHeader title="UBICACIONES" icon="📍" color="var(--primary)" />
            <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 10, lineHeight: 1.6 }}>
              Una cancha por línea. La primera es la predeterminada al crear partidos.
              {savingText === 'ubicaciones' && <span style={{ marginLeft: 8, color: 'var(--text-dim)' }}>guardando...</span>}
            </div>
            <textarea
              rows={4}
              value={(settings['ubicaciones'] as string) ?? ''}
              placeholder={club.id === MBAFC_CLUB_ID ? 'Maracaná, Cali' : 'Nombre de la cancha, ciudad'}
              onChange={e => setSettings(prev => ({ ...prev, ubicaciones: e.target.value }))}
              onBlur={e => guardarTexto('ubicaciones', e.target.value)}
              style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical' }}
            />
          </Card>

          </Group>

          {/* ── Puntaje ── */}
          <Group show={sub === 'puntaje'}>

          {/* Insignias + rangos de puntaje */}
          {on('usar_votacion') && <BadgesEditor badges={badges} onChange={setBadges} />}
          {on('usar_rating') && <TiersEditor tiers={tiers} onChange={setTiers} />}
          {!on('usar_votacion') && !on('usar_rating') && (
            <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>Tu club tiene apagados el puntaje y la votación.</div>
          )}

          {/* Quórum de reconocimientos */}
          {on('usar_votacion') && <Card padding="20px 24px">
            <SectionHeader title="QUÓRUM DE RECONOCIMIENTOS" icon="🏅" color="var(--amber)" />
            <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 14, lineHeight: 1.6 }}>
              Cuánto respaldo necesita una votación para repartir el reconocimiento.
              Se asigna si el ganador llega a los votos mínimos <b>o</b> si votó
              suficiente gente — y nunca por debajo del piso.
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              {RECO_CONFIG.map(({ key, label, desc, def }) => (
                <div key={key} style={{ minWidth: 0 }}>
                  <label className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.1em', display: 'block', marginBottom: 6 }}>
                    {label}
                    {savingText === key && <span style={{ marginLeft: 8, color: 'var(--text-dim)' }}>guardando...</span>}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={(settings[key] as string) ?? ''}
                    placeholder={def}
                    onChange={e => setSettings(prev => ({ ...prev, [key]: e.target.value }))}
                    onBlur={e => guardarTexto(key, e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4 }}>{desc}</div>
                </div>
              ))}
            </div>
            <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 12, lineHeight: 1.6 }}>
              Aplica desde el próximo conteo. Los reconocimientos ya asignados no cambian
              salvo que se reabra y vuelva a cerrarse la votación.
            </div>

            {on('usar_rating') && <>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
              marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border)',
            }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 500 }}>Castigar a quien no vota</div>
                <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.6 }}>
                  Jugó el partido y no evaluó a nadie: −0.02. Cuenta cualquier
                  evaluación enviada, incluidos los &ldquo;No aplica&rdquo; y los pulgares sueltos.
                  <br /><br />
                  No se aplica si las votaciones no llegaron a abrirse, ni si la
                  votación <b>sí alcanzó</b> los votantes mínimos del quórum — si hubo
                  votos suficientes los reconocimientos se repartieron igual y nadie
                  salió perjudicado.
                </div>
              </div>
              <ToggleSwitch
                checked={settings[CASTIGO_NO_VOTAR_KEY] !== false}
                onChange={v => toggleSetting(CASTIGO_NO_VOTAR_KEY, v)}
              />
            </div>

            <div style={{ marginTop: 14 }}>
              <label className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.1em', display: 'block', marginBottom: 6 }}>
                SOLO PARTIDOS DESDE
                {savingText === CASTIGO_DESDE_KEY && <span style={{ marginLeft: 8, color: 'var(--text-dim)' }}>guardando...</span>}
              </label>
              <input
                type="date"
                value={(settings[CASTIGO_DESDE_KEY] as string) ?? ''}
                onChange={e => setSettings(prev => ({ ...prev, [CASTIGO_DESDE_KEY]: e.target.value }))}
                onBlur={e => guardarTexto(CASTIGO_DESDE_KEY, e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', maxWidth: 220 }}
              />
              <div className="mono" style={{ fontSize: 12, color: (settings[CASTIGO_DESDE_KEY] as string) ? 'var(--text-dim)' : 'var(--amber)', marginTop: 6, lineHeight: 1.6 }}>
                {(settings[CASTIGO_DESDE_KEY] as string)
                  ? 'Los partidos anteriores a esta fecha nunca se castigan, ni al recalcular.'
                  : 'Sin fecha no se castiga a nadie. Ponla en el próximo partido para que la regla no sea retroactiva.'}
              </div>
            </div>
            </>}
          </Card>}

          {/* Recalcular ratings — superadmin */}
          {isSuperAdmin && on('usar_rating') && (
            <Card padding="20px 24px">
              <SectionHeader title="RECALCULAR RATINGS" icon="♻️" color="var(--mini)" />
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 14, lineHeight: 1.6 }}>
                Reconstruye el rating de todo el club desde cero, replayando cada
                partido con las reglas de hoy. Los ratings viejos se calcularon con
                reglas anteriores (la falta restaba en cada partido, el tope era
                0.05, los pulgares no contaban).
                <br /><br />
                Es seguro repetirlo: el resultado solo depende de los datos, no de
                cuántas veces se corra. Los ratings van a cambiar visiblemente.
                <br /><br />
                <span style={{ color: 'var(--amber)' }}>
                  Un jugador baneado o sin aprobar queda en 3.00: el motor solo
                  califica a quien está activo hoy, y no hay registro histórico de
                  esos dos campos.
                </span>
              </div>
              <button
                onClick={recalcular}
                disabled={recalculando}
                className="btn"
                style={{ fontSize: 12, borderColor: 'var(--mini)', color: 'var(--mini)' }}
              >
                {recalculando ? 'Recalculando...' : '♻️ Recalcular todo'}
              </button>
              {recalculoResult && (
                <div className="mono" style={{
                  fontSize: 12, marginTop: 12, lineHeight: 1.7, whiteSpace: 'pre-wrap',
                  color: recalculoResult.ok ? 'var(--pos)' : 'var(--red)',
                }}>
                  {recalculoResult.msg}
                </div>
              )}
            </Card>
          )}

          {/* Recomprimir avatares — superadmin */}
          {isSuperAdmin && (
            <Card padding="20px 24px">
              <SectionHeader title="RECOMPRIMIR AVATARES" icon="🗜️" color="var(--mini)" />
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 14, lineHeight: 1.6 }}>
                Las fotos de perfil viejas se guardaron a 800 px en PNG: cerca de
                500 KB cada una, para verse del tamaño de una moneda. Abrir la
                lista de jugadores baja varios MB y por eso los avatares salen a
                medias en datos móviles. Esto las deja en 256 px WebP, unas 25
                veces más livianas.
                <br /><br />
                Se puede repetir sin daño: salta las que ya están optimizadas.
                Nunca borra nada — escribe sobre el mismo archivo.
                <br /><br />
                <span style={{ color: 'var(--amber)' }}>
                  Recomprimir es con pérdida y no tiene vuelta atrás: el original
                  de 800 px no se recupera. A ese tamaño no se nota, pero conviene
                  saberlo. Deja esta pantalla abierta hasta que termine — el
                  trabajo lo hace este navegador.
                </span>
              </div>
              <button
                onClick={recomprimirAvatares}
                disabled={avatarsRunning}
                className="btn"
                style={{ fontSize: 12, borderColor: 'var(--mini)', color: 'var(--mini)' }}
              >
                {avatarsRunning ? 'Procesando...' : '🗜️ Recomprimir avatares'}
              </button>
              {avatarsResult && (
                <div className="mono" style={{
                  fontSize: 12, marginTop: 12, lineHeight: 1.7, whiteSpace: 'pre-wrap',
                  color: avatarsResult.ok ? 'var(--pos)' : 'var(--amber)',
                }}>
                  {avatarsResult.msg}
                </div>
              )}
            </Card>
          )}

          {/* Faltas */}
          {on('usar_rating') && <Card padding="20px 24px">
            <SectionHeader title="FALTAS" icon="📉" color="var(--amber)" />
            <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 14, lineHeight: 1.6 }}>
              No inscribirse solo resta cuando ya hay racha. Cualquier señal de
              presencia la corta — jugar, quedar en espera, o una ausencia marcada
              por un admin — así que quien no puede un día fijo de la semana nunca
              acumula.
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              {FALTAS_CONFIG.map(({ key, label, desc, def }) => (
                <div key={key} style={{ minWidth: 0 }}>
                  <label className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.1em', display: 'block', marginBottom: 6 }}>
                    {label}
                    {savingText === key && <span style={{ marginLeft: 8, color: 'var(--text-dim)' }}>guardando...</span>}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={(settings[key] as string) ?? ''}
                    placeholder={def}
                    onChange={e => setSettings(prev => ({ ...prev, [key]: e.target.value }))}
                    onBlur={e => guardarTexto(key, e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4 }}>{desc}</div>
                </div>
              ))}
            </div>
          </Card>}

          {/* Pulgares */}
          {on('usar_votacion') && on('usar_pulgares') && <Card padding="20px 24px">
            <SectionHeader title="PULGARES" icon="👍" color="var(--primary)" />
            <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 14, lineHeight: 1.6 }}>
              Los 👍/👎 de la evaluación mueven el rating por grupos, no de a uno.
              Los dos lados cuentan por separado: 4 👍 y 3 👎 en el mismo partido
              son un escalón arriba y uno abajo.
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              {THUMBS_CONFIG.map(({ key, label, desc, def }) => (
                <div key={key} style={{ minWidth: 0 }}>
                  <label className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.1em', display: 'block', marginBottom: 6 }}>
                    {label}
                    {savingText === key && <span style={{ marginLeft: 8, color: 'var(--text-dim)' }}>guardando...</span>}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={(settings[key] as string) ?? ''}
                    placeholder={def}
                    onChange={e => setSettings(prev => ({ ...prev, [key]: e.target.value }))}
                    onBlur={e => guardarTexto(key, e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4 }}>{desc}</div>
                </div>
              ))}
            </div>
          </Card>}

          {/* Configuración de juego — superadmin only */}
          {isSuperAdmin && (
            <Card padding="20px 24px">
              <SectionHeader title="CONFIGURACIÓN DE JUEGO" icon="🎮" color="var(--mini)" />
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 14, lineHeight: 1.6 }}>
                Cómo se arman y juegan los equipos de este club. Solo superadmin.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
                {GAME_CONFIG.map(({ key, label, desc, def }) => (
                  <div key={key} style={{ minWidth: 0 }}>
                    <label className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.1em', display: 'block', marginBottom: 6 }}>
                      {label}
                      {savingText === key && <span style={{ marginLeft: 8, color: 'var(--text-dim)' }}>guardando...</span>}
                    </label>
                    <input
                      type="text"
                      value={(settings[key] as string) ?? ''}
                      placeholder={def}
                      onChange={e => setSettings(prev => ({ ...prev, [key]: e.target.value }))}
                      onBlur={e => guardarTexto(key, e.target.value)}
                      style={{ width: '100%', boxSizing: 'border-box' }}
                    />
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4 }}>{desc}</div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          </Group>

          {/* ── Diagnóstico ── */}
          <Group show={sub === 'diagnostico'}>

          {/* Test email */}
          <Card padding="20px 24px">
            <SectionHeader title="ENVIAR EMAIL DE PRUEBA" icon="📧" color="var(--text-muted)" />
            <ButtonGroup gap={8}>
              <input
                type="email"
                placeholder="correo@ejemplo.com"
                value={testEmailAddr}
                onChange={e => { setTestEmailAddr(e.target.value); setTestEmailResult(null) }}
                style={{ flex: 1 }}
              />
              <button
                onClick={enviarEmailPrueba}
                disabled={testEmailSending || !testEmailAddr}
                className="btn btn-ghost"
                style={{ fontSize: 12, padding: '10px 18px', whiteSpace: 'nowrap' }}
              >
                {testEmailSending ? 'Enviando...' : 'Enviar'}
              </button>
            </ButtonGroup>
            {testEmailResult && (
              <div className="mono" style={{
                fontSize: 12, marginTop: 10, padding: '8px 12px', borderRadius: 10,
                ...(testEmailResult.ok
                  ? { color: 'var(--pos)', background: 'var(--pos-soft)', border: '1px solid var(--pos-line)' }
                  : { color: 'var(--red)', background: 'var(--neg-soft)', border: '1px solid var(--neg-line)' }),
              }}>
                {testEmailResult.ok ? '✓ ' : '✕ '}{testEmailResult.msg}
            </div>
            )}
          </Card>

          {/* Diagnóstico de notificaciones */}
          <Card padding="20px 24px">
            <SectionHeader title="DIAGNÓSTICO DE NOTIFICACIONES" icon="🔬" color="var(--text-muted)" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <button
                  onClick={enviarNotifPrueba}
                  disabled={notifPruebaSending}
                  className="btn btn-ghost"
                  style={{ fontSize: 12, padding: '10px 18px', whiteSpace: 'nowrap' }}
                >
                  {notifPruebaSending ? 'Enviando...' : '🔔 Enviar notificación de prueba'}
                </button>
                {notifPruebaResult && (
                  <div className="mono" style={{
                    fontSize: 12, marginTop: 8, padding: '8px 12px', borderRadius: 10,
                    ...(notifPruebaResult.ok
                      ? { color: 'var(--pos)', background: 'var(--pos-soft)', border: '1px solid var(--pos-line)' }
                      : { color: 'var(--red)', background: 'var(--neg-soft)', border: '1px solid var(--neg-line)' }),
                  }}>
                    {notifPruebaResult.ok ? '✓ ' : '✕ '}{notifPruebaResult.msg}
                  </div>
                )}
              </div>
              {isSuperAdmin && <div>
                <button
                  onClick={dispararCron}
                  disabled={cronSending}
                  className="btn btn-ghost"
                  style={{ fontSize: 12, padding: '10px 18px', whiteSpace: 'nowrap' }}
                >
                  {cronSending ? 'Ejecutando...' : '▶ Disparar cron manualmente'}
                </button>
                {cronResult && (
                  <div className="mono" style={{
                    fontSize: 12, marginTop: 8, padding: '8px 12px', borderRadius: 10,
                    ...(cronResult.ok
                      ? { color: 'var(--pos)', background: 'var(--pos-soft)', border: '1px solid var(--pos-line)' }
                      : { color: 'var(--red)', background: 'var(--neg-soft)', border: '1px solid var(--neg-line)' }),
                  }}>
                    {cronResult.ok ? '✓ ' : '✕ '}{cronResult.msg}
                  </div>
                )}
              </div>}
            </div>
          </Card>

          {/* Cron info */}
          <Card padding="16px 24px">
            <SectionHeader title="CRON SCHEDULE" icon="⏱" color="var(--text-muted)" />
            <div className="mono" style={{ fontSize: 13 }}>
              <span style={{ color: 'var(--primary)' }}>0 15 * * *</span>
              <span style={{ color: 'var(--text-muted)', marginLeft: 12 }}>→ 10:00 AM Colombia (15:00 UTC)</span>
            </div>
            <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 8 }}>
              Corre diariamente. Envía push + email de apertura e inscripciones. Verifica recordatorio (≤10h antes), cupos y promoción de invitados.
            </div>
          </Card>

          </Group>

        </div>
      )}
    </div>
  )
}
