'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { Numero } from '@/components/Numero'
import { Contador } from '@/components/Contador'
import { useClub } from '@/hooks/useClub'
import { moduloActivo } from '@/lib/modulos'
import { Segmentado } from '@/components/Segmentado'
import { formatRating } from '@/lib/tier'
import {
  calcularPuntaje, clampRating, round3, formatDelta, explicarMotivo,
  CAP_NORMAL, CAP_MINI, STEP, BASE_RATING,
  type Resultado, type SenalesPartido,
} from '@/lib/puntaje'
import { Icono } from '@/components/Icono'

/**
 * Reglas del puntaje + simulador.
 *
 * Nació de un reclamo directo: nadie sabía por qué su número subía o bajaba.
 * Las reglas estaban escritas, sí — en un comentario de lib/rating.ts, que no
 * es un lugar donde alguien del club vaya a leerlas.
 *
 * Lo importante de esta pantalla no es el texto, es que la cuenta la hace
 * `calcularPuntaje`, la MISMA función que corre en el servidor al cerrar las
 * votaciones. Un simulador que reimplemente la fórmula se desincroniza a la
 * primera y queda mintiendo con cara de autoridad.
 */

interface Badge { id: string; emoji: string; nombre: string; signo: 'positivo' | 'negativo' | 'neutral' }

interface Datos {
  reglas: { step: number; capNormal: number; capMini: number; thumbsPaso: number; faltasGap: number }
  castigo: { activo: boolean; desde: string | null }
  quorum: { minVotos: number; minVotantes: number; minGanador: number }
  badges: Badge[]
  mi_puntaje: number
  mi_id: string
  tabla: { id: string; username: string; avatar_url: string | null; numero: number | null; puntaje: number; puesto: number }[]
  mios: { delta: number; puntaje: number }[]
}

type FilaGoles = { id: string; username: string; avatar_url: string | null; numero: number | null; goles: number; asistencias: number; puesto: number }
interface Goleadores {
  anio: string
  mi_id: string
  tabla: FilaGoles[]
  asistidores: FilaGoles[]
}

function TablaGoleadores() {
  const [d, setD] = useState<Goleadores | null>(null)
  const [error, setError] = useState(false)
  const [que, setQue] = useState<'goles' | 'asistencias'>('goles')
  useEffect(() => {
    fetch('/api/goles').then(r => (r.ok ? r.json() : Promise.reject())).then(setD).catch(() => setError(true))
  }, [])
  if (error) return <div style={{ color: 'var(--amber)' }}>No se pudieron cargar los goleadores.</div>
  if (!d) return <LoadingSpinner text="Cargando..." />
  const lista = que === 'goles' ? d.tabla : d.asistidores
  return (
    <div className="entra-der">
      <div style={{ marginBottom: 20 }}><Segmentado label="Qué contar" opciones={[['goles', 'Goles'], ['asistencias', 'Asistencias']]} valor={que} onChange={setQue} /></div>
      <h2 className="subtitulo" style={{ marginBottom: 12 }}>{que === 'goles' ? 'Goleadores' : 'Asistidores'} {d.anio}</h2>
      {lista.length === 0 && <div style={{ color: 'var(--text-muted)' }}>Aún no hay {que === 'goles' ? 'goles anotados' : 'asistencias anotadas'} este año.</div>}
      <div key={que} className="cascada">
        {lista.map(f => (
          <Fila key={f.id} mio={f.id === d.mi_id} puesto={f.puesto} url={f.avatar_url} numero={f.numero} username={f.username} valor={String(f[que])} />
        ))}
      </div>
    </div>
  )
}

function Fila({ mio, puesto, url, numero, username, valor }: { mio: boolean; puesto: number; url: string | null; numero: number | null; username: string; valor: string }) {
  return (
    <div className="fila" style={mio ? { background: 'var(--primary)', color: 'var(--on-primary)', borderRadius: 16, border: 0, padding: '8px 12px', margin: '0 -12px', width: 'calc(100% + 24px)', fontWeight: 700 } : undefined}>
      <span className="mono" style={{ width: 28, fontWeight: 700, flexShrink: 0 }}>{puesto}</span>
      <PlayerAvatar url={url} username={username} numero={numero} size={34} />
      <span style={{ flex: 1, minWidth: 0, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{username}</span>
      <span className="mono" style={{ fontWeight: 700 }}>{valor}</span>
    </div>
  )
}

const VERDE = 'var(--pos)'
const ROJO = 'var(--red)'
// Alto de la barra de arriba, que también está pegada: el resultado se pega
// justo debajo y no encima de ella.
const ALTO_NAV = 54

const colorDelta = (n: number) => (n > 0 ? VERDE : n < 0 ? ROJO : 'var(--text-dim)')

function Chip({ activo, onClick, color, children, flex }: {
  activo: boolean; onClick: () => void; color?: string; children: React.ReactNode; flex?: boolean
}) {
  return (
    <button
      onClick={onClick}
      className="mono"
      style={{
        minHeight: 44, padding: '8px 14px', fontSize: 13, cursor: 'pointer', borderRadius: 10,
        whiteSpace: 'nowrap', flex: flex ? 1 : undefined,
        border: `1px solid ${activo ? (color ?? VERDE) : 'var(--border)'}`,
        background: activo ? 'var(--bg-elevated)' : 'transparent',
        color: activo ? (color ?? VERDE) : 'var(--text-dim)',
      }}
    >
      {children}
    </button>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 26 }}>
      <h2 className="subtitulo" style={{ marginBottom: 12 }}>{titulo}</h2>
      {children}
    </div>
  )
}

export default function PuntajePage() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [vista, setVista] = useState<'tabla' | 'goles' | 'reglas'>('tabla')
  const ajustes = useClub().settings
  const conGoles = moduloActivo(ajustes, 'usar_goles')
  const conMini = moduloActivo(ajustes, 'usar_minitorneo')
  const conPulgares = moduloActivo(ajustes, 'usar_pulgares')

  // ── Estado del simulador ──
  const [esMini, setEsMini] = useState(false)
  const [jugo, setJugo] = useState(true)
  const [resultado, setResultado] = useState<Resultado>('ganó')
  const [ganados, setGanados] = useState<Set<string>>(new Set())
  const [likes, setLikes] = useState(0)
  const [dislikes, setDislikes] = useState(0)
  const [voto, setVoto] = useState(true)
  const [racha, setRacha] = useState(1)

  useEffect(() => {
    if (window.location.hash === '#reglas') setVista('reglas')
    fetch('/api/puntaje')
      .then(async r => {
        const d = await r.json().catch(() => ({}))
        if (r.status === 401) { window.location.href = '/login'; return }
        if (!r.ok) { setError(d.error ?? 'No se pudieron cargar las reglas'); return }
        setDatos(d as Datos)
      })
      .catch(() => setError('No se pudieron cargar las reglas'))
  }, [])

  const toggleBadge = (id: string) => {
    setGanados(prev => {
      const s = new Set(prev)
      if (s.has(id)) s.delete(id); else s.add(id)
      return s
    })
  }

  const calculo = useMemo(() => {
    if (!datos) return null
    const positivos = datos.badges.filter(b => b.signo === 'positivo').map(b => b.id)
    const senales: SenalesPartido = {
      jugo,
      resultado: jugo ? resultado : null,
      recoPos: [...ganados].filter(id => positivos.includes(id)).length,
      recoNeg: [...ganados].filter(id => !positivos.includes(id)).length,
      likes,
      dislikes,
      voto,
      ausente: false,
      rachaFaltas: racha,
    }
    return calcularPuntaje(senales, {
      thumbsPaso: datos.reglas.thumbsPaso,
      faltasGap: datos.reglas.faltasGap,
      // El castigo solo existe si el club lo tiene prendido con fecha puesta.
      castigaNoVotar: datos.castigo.activo && datos.castigo.desde !== null,
    }, esMini)
  }, [datos, jugo, resultado, ganados, likes, dislikes, voto, racha, esMini])

  if (error) {
    return (
      <div className="container" style={{ paddingTop: 60, textAlign: 'center' }}>
        <div className="mono" style={{ fontSize: 13, color: 'var(--amber)' }}>{error}</div>
        <Link href="/" className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', display: 'inline-block', marginTop: 20 }}>← Volver</Link>
      </div>
    )
  }
  if (!datos || !calculo) return <div style={{ paddingTop: 60 }}><LoadingSpinner text="Cargando..." /></div>
  const { reglas, castigo, badges } = datos
  const positivos = badges.filter(b => b.signo === 'positivo')
  const negativos = badges.filter(b => b.signo === 'negativo')
  const paso = STEP.toFixed(2)
  const antes = datos.mi_puntaje
  const despues = clampRating(round3(antes + calculo.delta))
  const tope = esMini ? CAP_MINI : CAP_NORMAL
  const castigoActivo = castigo.activo && castigo.desde !== null
  const yo = datos.tabla.find(f => f.id === datos.mi_id)
  const ultimo = datos.mios.at(-1)
  return (
    <div style={{ minHeight: '100vh', paddingBottom: 60 }}>
      <nav style={{ borderBottom: '1px solid var(--border)', padding: '16px 0', position: 'sticky', top: 0, background: 'var(--bg)', zIndex: 30 }}>
        <div className="container" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h1 className="display" style={{ fontSize: 26, lineHeight: 1.2 }}>Puntaje</h1>
        </div>
      </nav>

      <div className="container" style={{ paddingTop: 20, maxWidth: 560 }}>
        <div style={{ marginBottom: 24 }}>
          <Segmentado label="Qué ver" opciones={conGoles ? [['tabla', 'Tabla'], ['goles', 'Goleadores'], ['reglas', 'Reglas']] : [['tabla', 'Tabla'], ['reglas', 'Cómo se calcula']]} valor={vista} onChange={setVista} />
        </div>

        {vista === 'goles' ? <TablaGoleadores /> : vista === 'tabla' ? (
          <>
            {yo && (
              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginBottom: 24 }}>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Tu puesto</div>
                  <div style={{ fontSize: yo.puesto > 9 ? 88 : 112, lineHeight: 0.86, marginTop: 8, fontWeight: 800, fontStretch: '125%', letterSpacing: '-0.05em', color: 'var(--primary)' }}><Numero valor={yo.puesto} desde={datos.tabla.length} />.º</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="titulo mono"><Numero valor={yo.puntaje} desde={1} formato={formatRating} /></div>
                  {ultimo && (
                    <div style={{ color: 'var(--text-muted)', fontSize: 15 }}>
                      {ultimo.delta === 0 ? 'Sin cambio' : `${ultimo.delta > 0 ? 'Subiste' : 'Bajaste'} ${formatDelta(Math.abs(ultimo.delta)).replace('+', '')}`}
                      <br />en el último partido
                    </div>
                  )}
                </div>
              </div>
            )}
            <div className="cascada">
            {datos.tabla.map(f => (
              <Fila key={f.id} mio={f.id === datos.mi_id} puesto={f.puesto} url={f.avatar_url} numero={f.numero} username={f.username} valor={formatRating(f.puntaje)} />
            ))}
            </div>
          </>
        ) : (
        <div className="entra-der">
        {/* ── Cómo funciona, en cuatro líneas ── */}
        <div style={{ padding: '14px 16px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 14, marginBottom: 24, lineHeight: 1.7 }}>
          <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Todos arrancan en <strong style={{ color: 'var(--text)' }}>{BASE_RATING.toFixed(2)}</strong> y el número se mueve
            de a poquito: cada señal de un partido vale <strong style={{ color: 'var(--text)' }}>{paso}</strong>.
            Sube y baja entre 1.00 y 5.00, y cada año se empieza de nuevo.
          </div>
          <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 8 }}>
            {castigoActivo || reglas.faltasGap > 0 ? 'Se aplica una sola vez, cuando cierran las votaciones del partido.' : 'Faltar no baja nada: solo cuenta lo que pasa en la cancha.'}
          </div>
        </div>

        {/* ── Simulador ──
            El resultado va ARRIBA de los controles y pegado al tope. Suelto
            debajo quedaba fuera de pantalla justo cuando uno toca los chips
            (medido a 390×844: los reconocimientos ocupan cuatro filas y lo
            empujan), y pegado abajo se montaba encima de la tabla de reglas.
            Un `sticky` solo se pega dentro de su padre, así que al terminar el
            simulador se despega solo y la tabla de abajo queda libre. */}
        <div style={{ marginBottom: 32 }}>
          <h2 className="subtitulo" style={{ marginBottom: 12 }}>Simula tu próximo partido</h2>

          <div style={{
            padding: 16, background: 'var(--bg-card)', borderRadius: 14, marginBottom: 14,
            border: `1px solid ${calculo.delta === 0 ? 'var(--border)' : colorDelta(calculo.delta)}`,
            position: 'sticky', top: ALTO_NAV, zIndex: 20,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div className="display" style={{ fontSize: 40, lineHeight: 1, color: colorDelta(calculo.delta) }}>
                {formatDelta(calculo.delta)}
              </div>
              <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                {formatRating(antes)} <span style={{ color: 'var(--text-dim)' }}>→</span>{' '}
                <strong style={{ color: 'var(--text)' }}>{formatRating(despues)}</strong>
              </div>
            </div>

            <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 5 }}>
              {calculo.lineas.map((l, i) => (
                <div key={i} className="mono" style={{ fontSize: 13, display: 'flex', gap: 8 }}>
                  <span style={{ flex: 1, minWidth: 0, color: l.escalones === 0 ? 'var(--text-dim)' : 'var(--text-muted)' }}>
                    {explicarMotivo(l.motivo)}
                  </span>
                  <span style={{ color: colorDelta(l.escalones) }}>
                    {formatDelta(l.escalones * STEP)}
                  </span>
                </div>
              ))}
            </div>

            {calculo.topado && (
              <div className="mono" style={{ fontSize: 13, color: 'var(--amber)', marginTop: 12, lineHeight: 1.6 }}>
                Te daba {formatDelta(calculo.bruto)}, pero el tope de {esMini ? 'un minitorneo' : 'un partido'} es
                ±{tope.toFixed(3)}. Lo que sobra se pierde para este partido, no para siempre.
              </div>
            )}

            {despues !== round3(antes + calculo.delta) && (
              <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 10 }}>
                Recortado al límite de la escala (1.00 – 5.00).
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {conMini && <div style={{ display: 'flex', gap: 6 }}>
              <Chip flex activo={!esMini} onClick={() => setEsMini(false)}>Partido normal</Chip>
              <Chip flex activo={esMini} color="var(--mini)" onClick={() => setEsMini(true)}><Icono n="trofeo" /> Minitorneo</Chip>
            </div>}

            {reglas.faltasGap > 0 && <div style={{ display: 'flex', gap: 6 }}>
              <Chip flex activo={jugo} onClick={() => setJugo(true)}>Jugué</Chip>
              <Chip flex activo={!jugo} color="var(--amber)" onClick={() => setJugo(false)}>No me inscribí</Chip>
            </div>}

            {jugo ? (
              <>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Chip flex activo={resultado === 'ganó'} onClick={() => setResultado('ganó')}>Gané</Chip>
                  <Chip flex activo={resultado === 'empató'} color="var(--amber)" onClick={() => setResultado('empató')}>Empaté</Chip>
                  <Chip flex activo={resultado === 'perdió'} color={ROJO} onClick={() => setResultado('perdió')}>Perdí</Chip>
                </div>

                {badges.length > 0 && <div>
                  <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginBottom: 8 }}>
                    Reconocimientos que te ganaste
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {badges.map(b => (
                      <Chip
                        key={b.id}
                        activo={ganados.has(b.id)}
                        color={b.signo === 'positivo' ? VERDE : ROJO}
                        onClick={() => toggleBadge(b.id)}
                      >
                        {b.emoji} {b.nombre}
                      </Chip>
                    ))}
                  </div>
                </div>}

                {conPulgares && <div>
                  <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginBottom: 8 }}>
                    Pulgares que te dieron — cada {reglas.thumbsPaso} valen {paso}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <Contador valor={likes} set={setLikes} max={30} label="👍 a favor" />
                    <Contador valor={dislikes} set={setDislikes} max={30} label="👎 en contra" />
                  </div>
                </div>}

                {castigoActivo && (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', flex: 1 }}>¿Evaluaste?</span>
                    <Chip activo={voto} onClick={() => setVoto(true)}>SÍ</Chip>
                    <Chip activo={!voto} color={ROJO} onClick={() => setVoto(false)}>NO</Chip>
                  </div>
                )}
              </>
            ) : (
              <Contador
                valor={racha} set={setRacha} max={12}
                label={<>Faltas seguidas <span style={{ color: 'var(--text-dim)' }}>(contando esta)</span></>}
              />
            )}
          </div>
        </div>

        {/* ── La tabla de reglas ── */}
        <Seccion titulo="Qué mueve el puntaje">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Regla valor={0} texto="Jugar" detalle="Presentarse no suma por sí solo: el número mide cómo juegas, no cuántas veces apareciste." />
            <Regla valor={+STEP} texto="Ganar" detalle="El empate no mueve nada." />
            <Regla valor={-STEP} texto="Perder" />
            {positivos.length > 0 && <Regla valor={+STEP} texto="Cada reconocimiento bueno"
              detalle={positivos.map(b => `${b.emoji} ${b.nombre}`).join(' · ')} />}
            {negativos.length > 0 && <Regla valor={-STEP} texto="Cada reconocimiento malo"
              detalle={negativos.map(b => `${b.emoji} ${b.nombre}`).join(' · ')} />}
            {conPulgares && <>
            <Regla valor={+STEP} texto={`Cada ${reglas.thumbsPaso} 👍 que te den`}
              detalle={`Sueltos no mueven nada. Con ${reglas.thumbsPaso * 2} son dos escalones. Los 👍 y los 👎 se cuentan por separado, no se restan entre sí. Si votan menos de ${datos.quorum.minVotantes}, no cuentan: así nadie adivina quién votó.`} />
            <Regla valor={-STEP} texto={`Cada ${reglas.thumbsPaso} 👎 que te den`} />
            </>}
            {castigoActivo && (
              <Regla valor={-STEP} texto="Jugar y no evaluar a nadie"
                detalle={`Solo si la votación de ese partido se quedó corta (menos de ${datos.quorum.minVotantes} votantes). Si votó suficiente gente los reconocimientos se repartieron igual, y no se le cobra a nadie.`} />
            )}
            {reglas.faltasGap > 0 && <Regla valor={-STEP} texto={`No inscribirse ${reglas.faltasGap} partidos seguidos`}
              detalle={`Las primeras ${reglas.faltasGap - 1} faltas seguidas son gratis, y cualquier partido que juegues vuelve la cuenta a cero. Quien solo puede los martes nunca acumula.`} />}
            <Regla valor={0} texto="Quedar en lista de espera"
              detalle="Te inscribiste; que no entraras no es culpa tuya. No baja nada." />
          </div>

          <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 12, lineHeight: 1.7, padding: '10px 12px', background: 'var(--bg-card)', borderRadius: 10, border: '1px solid var(--border)' }}>
            <strong style={{ color: 'var(--amber)' }}>Hay un tope por partido.</strong> Sumes lo que sumes, un partido
            normal no te mueve más de <strong style={{ color: 'var(--text)' }}>±{CAP_NORMAL.toFixed(3)}</strong>{conMini && <> y
            un minitorneo más de <strong style={{ color: 'var(--text)' }}>±{CAP_MINI.toFixed(2)}</strong></>}.
            Nadie pega un salto en una sola fecha.
          </div>
        </Seccion>

        <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 24, lineHeight: 1.7, textAlign: 'center' }}>
          Esta cuenta la hace exactamente el mismo código que corre al cerrar las votaciones.
          <br />
          Si acá dice {formatDelta(calculo.delta)}, eso es lo que te va a quedar.
        </div>
        </div>
        )}
      </div>
    </div>
  )
}

function Regla({ valor, texto, detalle }: { valor: number; texto: string; detalle?: string }) {
  return (
    <div style={{ padding: '10px 12px', background: 'var(--bg-card)', borderRadius: 10, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="mono" style={{ fontSize: 13, color: 'var(--text)' }}>{texto}</div>
        {detalle && (
          <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 4, lineHeight: 1.6 }}>{detalle}</div>
        )}
      </div>
      <div className="mono" style={{ fontSize: 13, color: colorDelta(valor), flexShrink: 0 }}>
        {valor === 0 ? '0.00' : formatDelta(valor)}
      </div>
    </div>
  )
}
