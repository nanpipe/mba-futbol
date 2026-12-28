'use client'

import { useClub, refrescarClub } from '@/hooks/useClub'
import { FONDO_CONFIG } from '@/lib/fondoConfig'
import { MODULOS, moduloActivo, type ModuloKey } from '@/lib/modulos'
import { MBAFC_CLUB_ID } from '@/lib/club'
import { useState, useCallback, useEffect } from 'react'
import { ToggleSwitch } from '@/components/admin/ToggleSwitch'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { Segmentado } from '@/components/Segmentado'
import { Aviso } from '@/components/Aviso'
import { GAME_CONFIG } from '@/lib/gameConfig'
import { RECO_CONFIG, THUMBS_CONFIG, CASTIGO_NO_VOTAR_KEY, CASTIGO_DESDE_KEY } from '@/lib/reconocimientos'
import { FALTAS_CONFIG } from '@/lib/faltas'
import { NOTIF_EVENTS } from '@/lib/notifications'
import { BadgesEditor, TiersEditor } from '@/components/admin/RatingConfigEditor'
import { DEFAULT_BADGES, type Badge } from '@/lib/categorias'
import { DEFAULT_TIERS, type TierConfig } from '@/lib/tier'
import { ColoresClub } from '@/components/admin/ColoresClub'
import { parseTema, type Tema } from '@/lib/tema'
import { CuadroIcono, Icono, type NombreIcono } from '@/components/Icono'

type SubTab = 'club' | 'puntaje' | 'notificaciones'

const SUB_TABS = [
  ['club', 'Club'], ['puntaje', 'Votación'], ['notificaciones', 'Avisos'],
] as const satisfies readonly (readonly [SubTab, string])[]

/** Hidden with `display:none` rather than unmounted, so unsaved text survives switching. */
function Group({ show, children }: { show: boolean; children: React.ReactNode }) {
  return <div style={{ display: show ? 'block' : 'none' }}>{children}</div>
}

/** Un tema por renglón, cerrado: abiertos todos, la pantalla medía 5.700 px. */
function Bloque({ titulo, icono, children }: { titulo: string; icono: NombreIcono; children: React.ReactNode }) {
  return (
    <details>
      <summary className="fila"><CuadroIcono n={icono} />{titulo}</summary>
      <div style={{ padding: '16px 0 24px' }}>{children}</div>
    </details>
  )
}

const Nota = ({ children }: { children: React.ReactNode }) => (
  <div style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 14, lineHeight: 1.5 }}>{children}</div>
)

interface Campo { key: string; label: string; desc?: string; def?: string; min?: number; max?: number }

interface Props {
  active: boolean
  isSuperAdmin?: boolean
}

export function TabAjustes({ active, isSuperAdmin = false }: Props) {
  const [settings, setSettings] = useState<Record<string, boolean | string>>({
    usuarios_pueden_cambiar_username: false,
  })
  const [sub, setSub] = useState<SubTab>('club')
  const [badges, setBadges] = useState<Badge[]>(DEFAULT_BADGES)
  const [tiers, setTiers] = useState<TierConfig[]>(DEFAULT_TIERS)
  // null hasta que llega del servidor: el editor no se monta con un tema
  // supuesto que después cambie debajo de quien lo está mirando.
  const [tema, setTema] = useState<Tema | null>(null)
  const [settingsLoading, setSettingsLoading] = useState(false)
  const [guardados, setGuardados] = useState<Record<string, unknown>>({})
  const [recalculando, setRecalculando] = useState(false)
  const [recalculoResult, setRecalculoResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [aviso, setAviso] = useState<{ ok: boolean; msg: string } | null>(null)

  const cargarSettings = useCallback(async () => {
    setSettingsLoading(true)
    const json = await fetch('/api/admin?accion=settings').then(r => r.ok ? r.json() : null).catch(() => null)
    if (json) {
      setSettings(prev => ({ ...prev, ...(json.settings ?? {}) }))
      setGuardados(json.settings ?? {})
      if (Array.isArray(json.badges) && json.badges.length) setBadges(json.badges)
      if (Array.isArray(json.tiers) && json.tiers.length) setTiers(json.tiers)
      setTema(parseTema(json.tema))
    } else {
      setAviso({ ok: false, msg: 'No se pudo cargar la configuración. Recarga la página.' })
    }
    setSettingsLoading(false)
  }, [])

  useEffect(() => {
    if (active) cargarSettings()
  }, [active, cargarSettings])

  // Resolve a channel toggle: stored value if present, else the event default.
  const chanOn = (key: string, def: boolean) => {
    const v = settings[key]
    if (v === true || v === 'true') return true
    if (v === false || v === 'false') return false
    return def
  }

  const club = useClub()
  const on = (k: ModuloKey) => moduloActivo(settings, k)

  /** Los canales de avisos de una función apagada no se muestran. */
  const MODULO_DE_AVISO: Record<string, ModuloKey> = {
    evaluaciones: 'usar_votacion', recordatorio_votar: 'usar_votacion',
    badge_removido: 'usar_votacion', invitado: 'usar_invitados',
  }

  /** Guarda un ajuste. Si falla, la pantalla vuelve a lo que de verdad está guardado. */
  const guardar = async (key: string, value: boolean | string, antes: boolean | string) => {
    setSettings(prev => ({ ...prev, [key]: value }))
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'guardar_setting', key, value }),
    }).catch(() => null)
    if (!res?.ok) {
      const data = await res?.json().catch(() => null)
      setSettings(prev => ({ ...prev, [key]: antes }))
      setAviso({ ok: false, msg: data?.error ?? 'No se pudo guardar. Intenta de nuevo.' })
      return
    }
    setGuardados(prev => ({ ...prev, [key]: value }))
    setAviso({ ok: true, msg: 'Guardado.' })
    refrescarClub()
  }
  const guardarTexto = (key: string, value: string) => {
    const antes = String(guardados[key] ?? '')
    if (value !== antes) guardar(key, value, antes)
  }

  // Va por lotes: el historial completo son cientos de consultas y la función se
  // cortaría por tiempo en una sola llamada. Cada respuesta dice desde qué fecha
  // sigue; null significa que terminó.
  const recalcular = async () => {
    if (!window.confirm(
      'Reconstruir el puntaje de TODO el club desde cero, con las reglas de hoy.\n\n' +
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

  const interruptor = (key: string, nombre: string, desc: string, valor: boolean) => (
    <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>{nombre}</div>
        <div style={{ fontSize: 14, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.4 }}>{desc}</div>
      </div>
      <ToggleSwitch checked={valor} label={nombre} onChange={v => guardar(key, v, valor)} />
    </div>
  )

  const campos = (lista: readonly Campo[], extra?: { disabled?: boolean }) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
      {lista.map(({ key, label, desc, def, min, max }) => (
        <div key={key} style={{ minWidth: 0 }}>
          <label htmlFor={`aj-${key}`} style={{ fontSize: 14, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>{label}</label>
          <input
            id={`aj-${key}`}
            type="text"
            inputMode={min !== undefined ? 'numeric' : undefined}
            maxLength={min === undefined ? max : undefined}
            disabled={extra?.disabled}
            value={String(settings[key] ?? '')}
            placeholder={def}
            onChange={e => setSettings(prev => ({ ...prev, [key]: e.target.value }))}
            onBlur={e => guardarTexto(key, e.target.value)}
            style={{ width: '100%', boxSizing: 'border-box' }}
          />
          {desc && <div style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 4, lineHeight: 1.5 }}>{desc}</div>}
        </div>
      ))}
    </div>
  )

  const modulos = (regla: boolean) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {MODULOS.filter(m => ('regla' in m) === regla).map(m => interruptor(m.key, m.nombre, m.descripcion, on(m.key)))}
    </div>
  )

  return (
    <div id="tab-ajustes" className="fade-in">
      <Aviso texto={aviso?.msg ?? ''} error={!aviso?.ok} onCerrar={() => setAviso(null)} />
      {settingsLoading ? (
        <LoadingSpinner />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 560 }}>
          <Segmentado label="Parte de la configuración" opciones={SUB_TABS} valor={sub} onChange={setSub} />

          <Group show={sub === 'club'}>
            {isSuperAdmin && (
              <>
                <Bloque titulo="Funciones" icono="modulos">
                  <Nota>Lo que apagues desaparece de la app. No se borra nada de lo guardado.</Nota>
                  {modulos(false)}
                </Bloque>
                <Bloque titulo="Reglas propias" icono="escudo">
                  <Nota>Costumbres de cada club. La mayoría no las necesita.</Nota>
                  {modulos(true)}
                </Bloque>
              </>
            )}

            <Bloque titulo="Datos del club" icono="balon">
              {campos([
                { key: 'club_nombre', label: 'Nombre', max: 40 },
                { key: 'club_ciudad', label: 'Ciudad', max: 60 },
              ], { disabled: !isSuperAdmin })}
              <div style={{ marginTop: 20 }}>
                {interruptor('usuarios_pueden_cambiar_username', 'Cada quien cambia su usuario', 'Desde su perfil, en Yo', chanOn('usuarios_pueden_cambiar_username', false))}
              </div>
            </Bloque>

            <Bloque titulo="Canchas" icono="lugar">
              <Nota>Una por línea. La primera sale puesta al crear un partido.</Nota>
              <textarea
                rows={4}
                aria-label="Canchas"
                value={String(settings['ubicaciones'] ?? '')}
                placeholder={club.id === MBAFC_CLUB_ID ? 'Maracaná, Cali' : 'Nombre de la cancha, ciudad'}
                onChange={e => setSettings(prev => ({ ...prev, ubicaciones: e.target.value }))}
                onBlur={e => guardarTexto('ubicaciones', e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical' }}
              />
            </Bloque>

            {isSuperAdmin && (
              <Bloque titulo="Cupos y horarios" icono="reloj">
                <Nota>Lo que sale puesto al crear un partido. En cada uno se puede cambiar.</Nota>
                {campos(GAME_CONFIG.filter(c => (c.key !== 'cupos_minitorneo' || on('usar_minitorneo')) && (c.key !== 'max_invitados' || on('usar_invitados'))))}
              </Bloque>
            )}

            {on('usar_invitados') && (
              <Bloque titulo="Invitados" icono="boleto">
                {campos([{ key: 'hora_promo_invitados', label: 'Hora en que los invitados toman los cupos libres', def: '2:00 PM', desc: 'El día del partido' }])}
              </Bloque>
            )}

            {on('usar_fondo') && <Bloque titulo="Fondo" icono="fondo">{campos(FONDO_CONFIG)}</Bloque>}

            {isSuperAdmin && tema && (
              <Bloque titulo="Colores" icono="paleta">
                <ColoresClub inicial={tema} clubNombre={typeof settings['club_nombre'] === 'string' && settings['club_nombre'] ? settings['club_nombre'] : club.nombre} />
              </Bloque>
            )}
          </Group>

          <Group show={sub === 'puntaje'}>
            {!on('usar_votacion') && !on('usar_rating') && <Nota>Tu club tiene apagados el puntaje y la votación.</Nota>}

            {on('usar_votacion') && (
              <>
                <Bloque titulo="Reconocimientos" icono="medalla"><BadgesEditor badges={badges} onChange={setBadges} /></Bloque>
                <Bloque titulo="Votos mínimos" icono="personas">
                  <Nota>
                    Un reconocimiento se entrega si el ganador llega a los votos mínimos <b>o</b> si votó
                    suficiente gente, y nunca por debajo del piso. Aplica desde el próximo conteo.
                  </Nota>
                  {campos(RECO_CONFIG)}
                </Bloque>
              </>
            )}

            {on('usar_votacion') && on('usar_pulgares') && (
              <Bloque titulo="Pulgares" icono="pulgar">
                <Nota>Mueven el puntaje por grupos, no de a uno. Los de arriba y los de abajo cuentan por separado.</Nota>
                {campos(THUMBS_CONFIG)}
              </Bloque>
            )}

            {on('usar_rating') && (
              <Bloque titulo="Nombres según el puntaje" icono="estrella"><TiersEditor tiers={tiers} onChange={setTiers} /></Bloque>
            )}

            {on('usar_rating') && on('usar_faltas') && (
              <Bloque titulo="Faltas" icono="baja">
                <Nota>Jugar, quedar en espera o una ausencia marcada por un admin devuelven la cuenta a cero.</Nota>
                {campos(FALTAS_CONFIG)}
              </Bloque>
            )}

            {on('usar_votacion') && on('usar_rating') && (
              <Bloque titulo="Castigo por no votar" icono="alerta">
                {interruptor(CASTIGO_NO_VOTAR_KEY, 'Restar a quien jugó y no votó', 'Baja 0.02, solo si la votación se quedó corta de votantes', chanOn(CASTIGO_NO_VOTAR_KEY, true))}
                <label htmlFor="aj-desde" style={{ fontSize: 14, color: 'var(--text-muted)', display: 'block', margin: '16px 0 6px' }}>Solo partidos desde</label>
                <input
                  id="aj-desde"
                  type="date"
                  value={String(settings[CASTIGO_DESDE_KEY] ?? '')}
                  onChange={e => setSettings(prev => ({ ...prev, [CASTIGO_DESDE_KEY]: e.target.value }))}
                  onBlur={e => guardarTexto(CASTIGO_DESDE_KEY, e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', maxWidth: 220 }}
                />
                {!settings[CASTIGO_DESDE_KEY] && (
                  <div style={{ fontSize: 14, color: 'var(--amber)', marginTop: 6 }}>Sin fecha no se castiga a nadie.</div>
                )}
              </Bloque>
            )}

            {isSuperAdmin && on('usar_rating') && (
              <Bloque titulo="Recalcular puntajes" icono="recargar">
                <Nota>
                  Rehace el puntaje de todo el club, partido por partido, con las reglas de hoy. Úsalo solo si
                  cambiaste una regla y quieres que valga hacia atrás: los números de todos van a cambiar.
                  Quien esté suspendido o sin aprobar queda en 3.00.
                </Nota>
                <button onClick={recalcular} disabled={recalculando} className="btn btn-ghost">
                  {recalculando ? 'Recalculando...' : <><Icono n="recargar" /> Recalcular todo</>}
                </button>
                {recalculoResult && (
                  <div style={{ fontSize: 13, marginTop: 12, lineHeight: 1.7, whiteSpace: 'pre-wrap', color: recalculoResult.ok ? 'var(--pos)' : 'var(--red)' }}>
                    {recalculoResult.msg}
                  </div>
                )}
              </Bloque>
            )}
          </Group>

          <Group show={sub === 'notificaciones'}>
            <Nota>Por dónde sale cada aviso.</Nota>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {(['admin', 'player'] as const).map(quien => (
                <div key={quien} style={{ marginBottom: 20 }}>
                  <div style={{ display: 'flex', alignItems: 'end', gap: 12, paddingBottom: 6, borderBottom: '1px solid var(--border)' }}>
                    <h2 className="subtitulo" style={{ flex: 1 }}>{quien === 'admin' ? 'A los admins' : 'A los jugadores'}</h2>
                    <div style={{ width: 52, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>Correo</div>
                    <div style={{ width: 52, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>Celular</div>
                  </div>
                  {NOTIF_EVENTS.filter(ev => ev.audience === quien && (!MODULO_DE_AVISO[ev.key] || on(MODULO_DE_AVISO[ev.key]))).map(ev => {
                    const claveEmail = ev.emailKey
                    const correo = claveEmail !== null && chanOn(claveEmail, ev.emailDefault)
                    const push = chanOn(ev.pushKey, ev.pushDefault)
                    return (
                      <div key={ev.key} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 15, fontWeight: 600 }}>{ev.label}</div>
                          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 1 }}>{ev.desc}</div>
                        </div>
                        <div style={{ width: 52, display: 'flex', justifyContent: 'center' }}>
                          {claveEmail && <ToggleSwitch checked={correo} label={`${ev.label}: correo`} onChange={v => guardar(claveEmail, v, correo)} />}
                        </div>
                        <div style={{ width: 52, display: 'flex', justifyContent: 'center' }}>
                          <ToggleSwitch checked={push} label={`${ev.label}: celular`} onChange={v => guardar(ev.pushKey, v, push)} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </Group>
        </div>
      )}
    </div>
  )
}
