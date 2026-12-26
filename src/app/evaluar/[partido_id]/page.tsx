'use client'

import { useState, useEffect, use } from 'react'
import { cargarMiembro } from '@/lib/miembroCliente'
import { ErrorReintentar } from '@/components/ErrorReintentar'
import Link from 'next/link'
import { DEFAULT_BADGES, type Badge } from '@/lib/categorias'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { ThumbsRater } from '@/components/ThumbsRater'
import { FormCenterLayout } from '@/components/FormCenterLayout'
import { ErrorAlert } from '@/components/ErrorAlert'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { Card } from '@/components/Card'

interface Compañero {
  id: string
  username: string
  avatar_url: string | null
  posicion: string
}

interface Ganador {
  username: string
  asignado: boolean
  revocado: boolean
}

interface Resultado {
  categoria: string
  emoji: string
  nombre: string
  ganador: string
  ganadores: Ganador[]
  votos: number
  abstenciones: number
  asignado: boolean
  empate: boolean
  motivo: string | null
}

function ResultadosPanel({ resultados, votantes }: { resultados: Resultado[]; votantes: number }) {
  const asignados = resultados.filter(r => r.asignado)
  const sinDueño = resultados.filter(r => !r.asignado)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {votantes > 0 && (
        <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 4 }}>
          {votantes} jugador{votantes !== 1 ? 'es' : ''} votó{votantes !== 1 ? 'aron' : ''} este partido
        </div>
      )}

      {asignados.map(r => (
        <div key={r.categoria} style={{
          display: 'flex', alignItems: 'center', gap: 16,
          padding: '14px 18px', background: 'var(--bg-card)',
          border: '1px solid var(--border)', borderRadius: 6,
        }}>
          <span style={{ fontSize: 28, flexShrink: 0 }}>{r.emoji}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.1em', marginBottom: 2 }}>
              {r.nombre}{r.empate && ' · EMPATE'}
            </div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{r.ganador}</div>
          </div>
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', flexShrink: 0, textAlign: 'right' }}>
            {r.votos} voto{r.votos !== 1 ? 's' : ''}
            {r.empate && <div style={{ fontSize: 12 }}>c/u</div>}
          </div>
        </div>
      ))}

      {/* Categorías que se quedaron sin dueño: mostrarlas con el motivo evita
          que parezca que la votación se perdió. */}
      {sinDueño.length > 0 && (
        <>
          <div className="mono" style={{
            fontSize: 12, letterSpacing: '0.1em', color: 'var(--text-dim)',
            marginTop: 12, marginBottom: 2,
          }}>
            SIN ASIGNAR
          </div>
          {sinDueño.map(r => (
            <div key={r.categoria} style={{
              display: 'flex', alignItems: 'center', gap: 16,
              padding: '12px 18px', background: 'transparent',
              border: '1px dashed var(--border)', borderRadius: 6, opacity: 0.75,
            }}>
              <span style={{ fontSize: 22, flexShrink: 0, filter: 'grayscale(1)' }}>{r.emoji}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.1em', marginBottom: 2 }}>{r.nombre}</div>
                <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)' }}>
                  {r.ganadores.some(g => g.revocado)
                    ? 'Quitado por un admin'
                    : r.motivo}
                  {r.abstenciones > 0 && ` · ${r.abstenciones} dijo${r.abstenciones !== 1 ? 'eron' : ''} "no aplica"`}
                </div>
              </div>
            </div>
          ))}
        </>
      )}

      <Link href="/" className="btn btn-ghost" style={{ display: 'block', textAlign: 'center', marginTop: 8 }}>← Volver al inicio</Link>
    </div>
  )
}

function PlayerChip({
  p,
  selected,
  onSelect,
}: {
  p: Compañero
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      onClick={onSelect}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        // 44 px: el mínimo para el pulgar. El borde sin elegir es el de los
        // controles (3:1) para que el chip se lea como botón y no como texto.
        minHeight: 44,
        padding: '6px 14px 6px 8px',
        borderRadius: 22,
        background: selected ? 'var(--primary)' : 'var(--bg-card)',
        border: `1px solid ${selected ? 'var(--primary)' : 'var(--border-light)'}`,
        color: selected ? '#000' : 'var(--text)',
        cursor: 'pointer',
        fontSize: 14,
        fontWeight: selected ? 600 : 400,
        transition: 'all 0.15s',
      }}
    >
      <PlayerAvatar url={p.avatar_url} username={p.username} size={28} borderColor="rgba(255,255,255,0.1)" />
      {p.username}
    </button>
  )
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/**
 * "el martes 29 de septiembre" — el último día para votar, que es el del
 * partido. Se arma a mano y no con `toLocaleDateString` porque esta pantalla se
 * pinta en el servidor y otra vez en el navegador, y los dos escriben las
 * fechas con espacios distintos: React lo cuenta como hydration mismatch.
 */
function cierreLegible(fecha: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha)
  if (!m) return ''
  const d = new Date(`${fecha}T00:00:00Z`)
  return `el ${DIAS[d.getUTCDay()]} ${Number(m[3])} de ${MESES[Number(m[2]) - 1]}`
}

export default function EvaluarPage({ params }: { params: Promise<{ partido_id: string }> }) {
  const { partido_id } = use(params)

  const [estado, setEstado] = useState<'loading' | 'closed' | 'not-participant' | 'already' | 'open' | 'done'>('loading')
  const [compañeros, setCompañeros] = useState<Compañero[]>([])
  const [badges, setBadges] = useState<Badge[]>(DEFAULT_BADGES)
  const [votos, setVotos] = useState<Record<string, string>>({})  // categoriaId → playerId
  const [thumbs, setThumbs] = useState<Record<string, 1 | 0 | -1>>({})  // playerId → ±1, 0 = neutral
  // Sentinel for "nobody deserves this one". Deliberately not a UUID, so even if
  // it ever reached the API the votado_id validation would reject it.
  const NO_APLICA = '__no_aplica__'
  const [partido, setPartido] = useState<{ fecha: string; dia_semana: string } | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [fallo, setFallo] = useState(false)
  const [votosFinales, setVotosFinales] = useState(0)
  const [resultados, setResultados] = useState<Resultado[] | null>(null)
  const [votantes, setVotantes] = useState(0)
  const [thumbsPaso, setThumbsPaso] = useState(3)
  const [conPulgares, setConPulgares] = useState(true)
  const [conRating, setConRating] = useState(true)
  const [apagada, setApagada] = useState(false)
  const [progreso, setProgreso] = useState<{ votaron: number; total: number } | null>(null)

  useEffect(() => {
    cargarMiembro().then(async m => {
      if (!m) return

      const res = await fetch(`/api/evaluaciones?partido_id=${partido_id}`)
      const data = await res.json()

      if (!res.ok) {
        // Un 403 con código no es "no participaste".
        if (['pendiente', 'sin_club', 'elegir'].includes(data.codigo)) { window.location.replace('/clubes'); return }
        if (data.codigo === 'modulo_apagado') { setApagada(true); setEstado('closed'); return }
        setEstado(res.status === 403 ? 'not-participant' : 'closed')
        return
      }

      setPartido(data.partido)
      if (Array.isArray(data.badges) && data.badges.length) setBadges(data.badges)
      if (data.resultados) setResultados(data.resultados)
      if (typeof data.votantes === 'number') setVotantes(data.votantes)
      if (typeof data.thumbs_paso === 'number') setThumbsPaso(data.thumbs_paso)
      if (data.progreso) setProgreso(data.progreso)
      setConPulgares(data.pulgares !== false)
      setConRating(data.rating !== false)

      if (!data.abierto) { setEstado(data.resultados ? 'already' : 'closed'); return }
      if (data.yaVoto)   { setEstado('already'); return }

      setCompañeros(data.compañeros)
      setEstado('open')
    }).catch(() => setFallo(true))
  }, [partido_id])

  const toggleVoto = (categoriaId: string, playerId: string) => {
    setVotos(prev => {
      if (prev[categoriaId] === playerId) {
        const next = { ...prev }
        delete next[categoriaId]
        return next
      }
      return { ...prev, [categoriaId]: playerId }
    })
  }

  const votosCount = Object.keys(votos).length
  const thumbsCount = Object.keys(thumbs).length

  const setThumb = (id: string, value: 1 | 0 | -1) => {
    setThumbs(prev => {
      if (prev[id] === value) {
        const next = { ...prev }
        delete next[id]
        return next
      }
      return { ...prev, [id]: value }
    })
  }

  const enviar = async () => {
    setEnviando(true)
    // "No aplica" es una respuesta, no un silencio: viaja con votado_id null
    // para que el servidor la distinga de una categoría que nadie miró.
    const votosArr = Object.entries(votos)
      .map(([categoria, votado_id]) => ({
        categoria,
        votado_id: votado_id === NO_APLICA ? null : votado_id,
      }))
    const votosReales = votosArr.filter(v => v.votado_id !== null).length
    const thumbsArr = Object.entries(thumbs)
      .filter(([, value]) => value !== 0)
      .map(([votado_id, value]) => ({ votado_id, value }))
    const res = await fetch('/api/evaluaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partido_id, votos: votosArr, thumbs: thumbsArr }),
    })
    const data = await res.json()
    if (res.ok) {
      setVotosFinales(votosReales)
      // If auto-closed (all voted), re-fetch to get resultados
      if (data.auto_cerrado) {
        const r2 = await fetch(`/api/evaluaciones?partido_id=${partido_id}`)
        const d2 = await r2.json()
        if (d2.resultados) setResultados(d2.resultados)
        if (typeof d2.votantes === 'number') setVotantes(d2.votantes)
      }
      setEstado('done')
    } else {
      setMensaje(data.error ?? 'Error enviando votos.')
    }
    setEnviando(false)
  }

  // ── States ───────────────────────────────────────────────────────────────
  if (fallo) return <ErrorReintentar />

  if (estado === 'loading') return (
    <FormCenterLayout>
      <LoadingSpinner text="CARGANDO..." />
    </FormCenterLayout>
  )

  if (estado === 'closed') return (
    <FormCenterLayout>
      <div style={{ textAlign: 'center', gap: 16, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ fontSize: 48 }}>⏰</div>
        <div className="display" style={{ fontSize: 28 }}>{apagada ? 'Sin votación' : 'Votación cerrada'}</div>
        <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          {apagada ? 'Tu club tiene la votación apagada.' : 'Los reconocimientos de este partido no están disponibles.'}
        </div>
        <Link href="/" className="btn btn-ghost" style={{ marginTop: 8, fontSize: 12 }}>← Volver al inicio</Link>
      </div>
    </FormCenterLayout>
  )

  if (estado === 'not-participant') return (
    <FormCenterLayout>
      <div style={{ textAlign: 'center', gap: 16, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ fontSize: 48 }}>🚫</div>
        <div className="display" style={{ fontSize: 28 }}>No participaste</div>
        <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          Solo los jugadores confirmados pueden votar.
        </div>
        <Link href="/" className="btn btn-ghost" style={{ marginTop: 8, fontSize: 12 }}>← Volver al inicio</Link>
      </div>
    </FormCenterLayout>
  )

  if (estado === 'already') return (
    <div style={{ minHeight: '100vh', paddingBottom: 60 }}>
      <nav style={{ borderBottom: '1px solid var(--border)', padding: '16px 0' }}>
        <div className="container" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link href="/" className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'none' }}>← INICIO</Link>
          <span className="display" style={{ fontSize: 18, letterSpacing: '0.08em' }}>RECONOCIMIENTOS</span>
          {partido && <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginLeft: 'auto' }}>{partido.dia_semana}</div>}
        </div>
      </nav>
      <div className="container" style={{ paddingTop: 32, maxWidth: 560 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>✅</div>
          <div className="display" style={{ fontSize: 24, marginBottom: 8 }}>¡Ya votaste!</div>
          {resultados ? (
            <div className="mono" style={{ fontSize: 12, color: 'var(--primary)' }}>Votación cerrada — estos son los ganadores:</div>
          ) : (
            <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Los reconocimientos se revelarán cuando cierre la votación.
              {progreso && ` (${progreso.votaron}/${progreso.total} votaron)`}
            </div>
          )}
        </div>
        {resultados && <ResultadosPanel resultados={resultados} votantes={votantes} />}
      </div>
    </div>
  )

  if (estado === 'done') return (
    <div style={{ minHeight: '100vh', paddingBottom: 60 }}>
      <nav style={{ borderBottom: '1px solid var(--border)', padding: '16px 0' }}>
        <div className="container" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link href="/" className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'none' }}>← INICIO</Link>
          <span className="display" style={{ fontSize: 18, letterSpacing: '0.08em' }}>RECONOCIMIENTOS</span>
          {partido && <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginLeft: 'auto' }}>{partido.dia_semana}</div>}
        </div>
      </nav>
      <div className="container" style={{ paddingTop: 32, maxWidth: 560 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ fontSize: 52, marginBottom: 8 }}>🎉</div>
          <div className="display" style={{ fontSize: 28, marginBottom: 8 }}>¡Gracias!</div>
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {votosFinales} reconocimiento{votosFinales !== 1 ? 's' : ''} enviado{votosFinales !== 1 ? 's' : ''}.
            {resultados
              ? ' Todos votaron — estos son los ganadores:'
              : ' Los badges se revelarán cuando todos voten o el admin cierre la votación.'}
          </div>
        </div>
        {resultados && <ResultadosPanel resultados={resultados} votantes={votantes} />}
        {!resultados && <Link href="/" className="btn btn-ghost" style={{ display: 'block', textAlign: 'center', marginTop: 16 }}>← Volver al inicio</Link>}
      </div>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', paddingBottom: 100 }}>
      {/* Nav */}
      <nav style={{
        borderBottom: '1px solid var(--border)', padding: '16px 0',
        position: 'sticky', top: 0, background: 'var(--bg)', zIndex: 10,
      }}>
        <div className="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Link href="/" className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'none' }}>← INICIO</Link>
            <span className="display" style={{ fontSize: 18, letterSpacing: '0.08em' }}>RECONOCIMIENTOS</span>
          </div>
          {partido && (
            <div className="mono nav-hide-sm" style={{ fontSize: 12, color: 'var(--text-dim)', flexShrink: 0, whiteSpace: 'nowrap' }}>
              {partido.dia_semana} {new Date(partido.fecha + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}
            </div>
          )}
        </div>
      </nav>

      <div className="container" style={{ paddingTop: 32, maxWidth: 560 }}>

        {/* Subtitle + progress */}
        <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 28, lineHeight: 1.7 }}>
          Vota por un compañero en cada categoría. Es anónimo y opcional.{' '}
          <span style={{ color: votosCount > 0 ? 'var(--primary)' : 'var(--text-dim)' }}>
            {votosCount}/{badges.length} votadas.
          </span>
          {progreso && (
            <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>
              · {progreso.votaron}/{progreso.total} jugadores votaron
            </span>
          )}
        </div>

        {/* Cuándo cierra. Antes no se decía en ninguna parte: el jugador abría
            la pantalla sin saber que tenía horas, no días, y que no votar le
            cuesta puntaje si la votación se queda corta. */}
        {partido && (
          <div className="mono" style={{
            fontSize: 12, lineHeight: 1.7, marginBottom: 24,
            padding: '12px 14px', borderRadius: 10,
            background: 'var(--bg-card)', border: '1px solid var(--border)',
          }}>
            <span style={{ color: 'var(--amber)' }}>⏰ Las votaciones cierran esta noche a medianoche</span>
            <span style={{ color: 'var(--text-dim)' }}> ({cierreLegible(partido.fecha)}).</span>
            <br />
            <span style={{ color: 'var(--text-dim)' }}>
              Si votan todos antes, se cierran en ese momento.
            </span>
          </div>
        )}

        {mensaje && (
          <div style={{ marginBottom: 20 }}>
            <ErrorAlert message={mensaje} />
          </div>
        )}

        {/* Category cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {badges.map(cat => {
            const noAplica = votos[cat.id] === NO_APLICA
            const winner = votos[cat.id] && !noAplica
              ? compañeros.find(c => c.id === votos[cat.id])
              : null

            return (
              <Card
                key={cat.id}
                padding="16px 20px"
                style={{
                  border: winner ? '1px solid var(--primary-line)' : noAplica ? '1px solid var(--border-light)' : '1px solid var(--border)',
                  transition: 'border-color 0.15s',
                }}
              >
                {/* Category header */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 26, lineHeight: 1 }}>{cat.emoji}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 15, fontWeight: 500 }}>{cat.nombre}</div>
                    {winner && (
                      <div className="mono" style={{ fontSize: 12, color: 'var(--primary)', letterSpacing: '0.08em', marginTop: 2 }}>
                        ✓ {winner.username}
                      </div>
                    )}
                  </div>
                  {winner && <span style={{ color: 'var(--primary)', fontSize: 18 }}>✓</span>}
                  {noAplica && <span className="mono" style={{ color: 'var(--text-dim)', fontSize: 12, letterSpacing: '0.08em' }}>SIN VOTO</span>}
                </div>

                {/* Player chips */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {compañeros.map(c => (
                    <PlayerChip
                      key={c.id}
                      p={c}
                      selected={votos[cat.id] === c.id}
                      onSelect={() => toggleVoto(cat.id, c.id)}
                    />
                  ))}
                  {/* Real abstention: marks the category as answered and sends no vote. */}
                  <button
                    onClick={() => toggleVoto(cat.id, NO_APLICA)}
                    className="mono"
                    style={{
                      fontSize: 12, minHeight: 44, padding: '8px 16px', borderRadius: 999, cursor: 'pointer',
                      background: noAplica ? 'var(--bg-elevated)' : 'none',
                      border: `1px solid ${noAplica ? 'var(--text-dim)' : 'var(--border-light)'}`,
                      color: noAplica ? 'var(--text-muted)' : 'var(--text-dim)',
                    }}
                  >
                    No aplica
                  </button>
                </div>
              </Card>
            )
          })}
        </div>

        {/* Thumbs: rate every teammate */}
        {conPulgares && <div style={{ marginTop: 28 }}>
          <div className="mono" style={{ fontSize: 12, letterSpacing: '0.12em', color: 'var(--text-muted)', marginBottom: 6 }}>
            ¿CÓMO JUGARON?
          </div>
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 14, lineHeight: 1.6 }}>
            Pulgar arriba o abajo a cada compañero. Anónimo y opcional.
            {conRating && ` Cada ${thumbsPaso} 👍 le suben un escalón de rating, y cada ${thumbsPaso} 👎 se lo bajan: un pulgar suelto no mueve a nadie.`}
          </div>
          <ThumbsRater teammates={compañeros} values={thumbs} onSet={setThumb} />
        </div>}
      </div>

      {/* Sticky send button */}
      <div style={{
        position: 'fixed', bottom: 0, left: 0, right: 0,
        background: 'var(--bg)', borderTop: '1px solid var(--border)',
        padding: '16px 24px', zIndex: 20,
      }}>
        <div className="container" style={{ maxWidth: 560 }}>
          {(() => {
            const total = votosCount + thumbsCount
            return (
              <button
                onClick={enviar}
                disabled={total === 0 || enviando}
                className="btn btn-primary"
                style={{
                  width: '100%', justifyContent: 'center',
                  padding: '14px', fontSize: 14,
                }}
              >
                {enviando
                  ? 'Enviando...'
                  : total === 0
                    ? (conPulgares ? 'Vota o califica al menos a un compañero' : 'Vota al menos en una categoría')
                    : `Enviar evaluación (${votosCount} 🏅${conPulgares ? ` · ${thumbsCount} 👍👎` : ''})`}
              </button>
            )
          })()}
        </div>
      </div>
    </div>
  )
}
