'use client'

import { cierreAutomatico } from '@/lib/reconocimientos'
import { useState, useEffect, use } from 'react'
import { cargarMiembro } from '@/lib/miembroCliente'
import { ErrorReintentar } from '@/components/ErrorReintentar'
import Link from 'next/link'
import { DEFAULT_BADGES, type Badge } from '@/lib/categorias'
import { festejo } from '@/lib/festejo'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { ThumbsRater } from '@/components/ThumbsRater'
import { FormCenterLayout } from '@/components/FormCenterLayout'
import { ErrorAlert } from '@/components/ErrorAlert'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { Icono } from '@/components/Icono'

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
  /** "3 goles": lo que decidió, cuando no hubo voto. */
  cuenta?: string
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
        <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginBottom: 4 }}>
          {votantes} jugador{votantes !== 1 ? 'es' : ''} votó{votantes !== 1 ? 'aron' : ''} este partido
        </div>
      )}

      {asignados.map(r => (
        <div key={r.categoria} style={{
          display: 'flex', alignItems: 'center', gap: 16,
          padding: '14px 18px', background: 'var(--bg-card)',
          border: '1px solid var(--border)', borderRadius: 14,
        }}>
          <span style={{ fontSize: 28, flexShrink: 0 }}>{r.emoji}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 2 }}>
              {r.nombre}{r.empate && ' · Empate'}
            </div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{r.ganador}</div>
          </div>
          <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', flexShrink: 0, textAlign: 'right' }}>
            {r.cuenta ?? `${r.votos} voto${r.votos !== 1 ? 's' : ''}`}
            {r.empate && <div style={{ fontSize: 13 }}>c/u</div>}
          </div>
        </div>
      ))}

      {/* Categorías que se quedaron sin dueño: mostrarlas con el motivo evita
          que parezca que la votación se perdió. */}
      {sinDueño.length > 0 && (
        <>
          <div className="mono" style={{
            fontSize: 13, color: 'var(--text-dim)',
            marginTop: 12, marginBottom: 2,
          }}>
            Sin asignar
          </div>
          {sinDueño.map(r => (
            <div key={r.categoria} style={{
              display: 'flex', alignItems: 'center', gap: 16,
              padding: '12px 18px', background: 'transparent',
              border: '1px dashed var(--border)', borderRadius: 14, opacity: 0.75,
            }}>
              <span style={{ fontSize: 22, flexShrink: 0, filter: 'grayscale(1)' }}>{r.emoji}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 2 }}>{r.nombre}</div>
                <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)' }}>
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
  const [partido, setPartido] = useState<{ fecha: string; dia_semana: string; votacion_desde?: string | null } | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [paso, setPaso] = useState(0)
  const [atras, setAtras] = useState(false)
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
      festejo()
    } else {
      setMensaje(data.error ?? 'Error enviando votos.')
    }
    setEnviando(false)
  }

  // ── States ───────────────────────────────────────────────────────────────
  if (fallo) return <ErrorReintentar />

  if (estado === 'loading') return (
    <FormCenterLayout>
      <LoadingSpinner text="Cargando..." />
    </FormCenterLayout>
  )

  if (estado === 'closed') return (
    <FormCenterLayout>
      <div style={{ textAlign: 'center', gap: 16, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ fontSize: 48 }}><Icono n="reloj" size={48} /></div>
        <div className="display" style={{ fontSize: 28 }}>{apagada ? 'Sin votación' : 'Votación cerrada'}</div>
        <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          {apagada ? 'Tu club tiene la votación apagada.' : 'Los reconocimientos de este partido no están disponibles.'}
        </div>
        <Link href="/" className="btn btn-ghost" style={{ marginTop: 8, fontSize: 13 }}>← Volver al inicio</Link>
      </div>
    </FormCenterLayout>
  )

  if (estado === 'not-participant') return (
    <FormCenterLayout>
      <div style={{ textAlign: 'center', gap: 16, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ fontSize: 48 }}><Icono n="prohibido" size={48} /></div>
        <div className="display" style={{ fontSize: 28 }}>No participaste</div>
        <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          Solo los jugadores confirmados pueden votar.
        </div>
        <Link href="/" className="btn btn-ghost" style={{ marginTop: 8, fontSize: 13 }}>← Volver al inicio</Link>
      </div>
    </FormCenterLayout>
  )

  if (estado === 'already') return (
    <div style={{ minHeight: '100vh', paddingBottom: 60 }}>
      <nav style={{ borderBottom: '1px solid var(--border)', padding: '16px 0' }}>
        <div className="container" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link href="/" className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none' }}>← Inicio</Link>
          <span className="display" style={{ fontSize: 18 }}>Reconocimientos</span>
          {partido && <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginLeft: 'auto' }}>{partido.dia_semana}</div>}
        </div>
      </nav>
      <div className="container" style={{ paddingTop: 32, maxWidth: 560 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}><Icono n="listo" size={40} /></div>
          <div className="display" style={{ fontSize: 24, marginBottom: 8 }}>¡Ya votaste!</div>
          {resultados ? (
            <div className="mono" style={{ fontSize: 13, color: 'var(--primary)' }}>Votación cerrada — estos son los ganadores:</div>
          ) : (
            <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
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
          <Link href="/" className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none' }}>← Inicio</Link>
          <span className="display" style={{ fontSize: 18 }}>Reconocimientos</span>
          {partido && <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginLeft: 'auto' }}>{partido.dia_semana}</div>}
        </div>
      </nav>
      <div className="container" style={{ paddingTop: 32, maxWidth: 560 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ fontSize: 52, marginBottom: 8 }}><Icono n="trofeo" size={52} /></div>
          <div className="display" style={{ fontSize: 28, marginBottom: 8 }}>¡Gracias!</div>
          <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            {votosFinales} reconocimiento{votosFinales !== 1 ? 's' : ''} enviado{votosFinales !== 1 ? 's' : ''}.
            {resultados
              ? ' Todos votaron — estos son los ganadores:'
              : ' Los reconocimientos se revelan cuando todos voten o el admin cierre la votación.'}
          </div>
        </div>
        {resultados && <ResultadosPanel resultados={resultados} votantes={votantes} />}
        {!resultados && <Link href="/" className="btn btn-ghost" style={{ display: 'block', textAlign: 'center', marginTop: 16 }}>← Volver al inicio</Link>}
      </div>
    </div>
  )

  // Una pregunta por pantalla y, al final, los pulgares.
  const totalPasos = badges.length + (conPulgares ? 1 : 0)
  const cat = badges[paso] as Badge | undefined
  const ultimo = paso >= totalPasos - 1
  const nada = votosCount + thumbsCount === 0
  const ir = (n: number) => { setAtras(n < paso); setPaso(n); window.scrollTo(0, 0) }

  return (
    <div style={{ minHeight: '100vh', paddingBottom: 'calc(110px + env(safe-area-inset-bottom))' }}>
      <div className="container" style={{ paddingTop: 16, maxWidth: 560 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          {paso === 0
            ? <Link href="/" aria-label="Volver al inicio" style={botonAtras}>{flechaAtras}</Link>
            : <button onClick={() => ir(paso - 1)} aria-label="Pregunta anterior" style={botonAtras}>{flechaAtras}</button>}
          <div aria-hidden style={{ flex: 1, display: 'flex', gap: 5 }}>
            {Array.from({ length: totalPasos }, (_, i) => (
              <div key={i} style={{ flex: 1, height: 6, borderRadius: 3, transition: 'background 0.35s', background: i <= paso ? 'var(--primary)' : 'var(--border)' }} />
            ))}
          </div>
          <span style={{ fontWeight: 600, fontSize: 15 }}>{paso + 1} de {totalPasos}</span>
        </div>

        {mensaje && <div style={{ marginBottom: 20 }}><ErrorAlert message={mensaje} /></div>}

        {/* Cuándo cierra: sin esto nadie sabe que tiene horas y no días. */}
        {paso === 0 && partido && (
          <div style={{ fontSize: 15, color: 'var(--text-muted)', marginBottom: 20, lineHeight: 1.5 }}>
            Es anónimo. Cierra a la medianoche, {cierreLegible(cierreAutomatico(partido.fecha, partido.votacion_desde)?.ultimoDia ?? partido.fecha)}, o antes, si votan todos
            {progreso && <> ({progreso.votaron} de {progreso.total} ya votaron)</>}.
          </div>
        )}

        <div key={paso} className={atras ? 'entra-izq' : 'entra-der'}>
        {cat ? (
          <>
            <h1 className="titulo" style={{ marginBottom: 20 }}>{cat.emoji} {cat.nombre}</h1>
            <div className="cascada" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              {compañeros.map(c => {
                const sel = votos[cat.id] === c.id
                return (
                  <button key={c.id} onClick={() => toggleVoto(cat.id, c.id)} aria-pressed={sel} className="opcion" style={{
                    minHeight: 72, padding: 12, border: 0, borderRadius: 22, cursor: 'pointer', textAlign: 'left',
                    display: 'flex', alignItems: 'center', gap: 10,
                    background: sel ? 'var(--primary)' : 'var(--bg-card)', color: sel ? 'var(--on-primary)' : 'var(--text)',
                  }}>
                    <PlayerAvatar url={c.avatar_url} username={c.username} size={40} />
                    <span style={{ minWidth: 0, fontWeight: 700, fontSize: 15, overflowWrap: 'anywhere' }}>{c.username}</span>
                  </button>
                )
              })}
            </div>
            <button onClick={() => { toggleVoto(cat.id, NO_APLICA) }} aria-pressed={votos[cat.id] === NO_APLICA} className="btn btn-ghost"
              style={{ width: '100%', marginTop: 14, ...(votos[cat.id] === NO_APLICA ? { background: 'var(--text)', color: 'var(--nav)' } : {}) }}>
              Nadie se lo ganó
            </button>
          </>
        ) : (
          <>
            <h1 className="titulo" style={{ marginBottom: 10 }}>¿Cómo jugaron?</h1>
            <div style={{ fontSize: 15, color: 'var(--text-muted)', marginBottom: 18, lineHeight: 1.5 }}>
              Es anónimo y opcional.
              {conRating && ` Cada ${thumbsPaso} 👍 suben un escalón el puntaje y cada ${thumbsPaso} 👎 lo bajan.`}
            </div>
            <ThumbsRater teammates={compañeros} values={thumbs} onSet={setThumb} />
          </>
        )}
        </div>
      </div>

      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 20, background: 'var(--nav)', padding: '12px 0 max(12px, env(safe-area-inset-bottom))' }}>
        <div className="container" style={{ maxWidth: 560 }}>
          <button onClick={ultimo ? enviar : () => ir(paso + 1)} disabled={enviando || (ultimo && nada)} className={`btn ${!ultimo && cat && !votos[cat.id] ? 'btn-ghost' : 'btn-primary'}`} style={{ width: '100%', minHeight: 56, fontSize: 17 }}>
            {enviando ? 'Enviando…' : !ultimo ? (cat && !votos[cat.id] ? 'Saltar' : 'Siguiente') : nada ? 'Vota al menos por alguien' : 'Enviar mis votos'}
          </button>
        </div>
      </div>
    </div>
  )
}

const botonAtras: React.CSSProperties = {
  width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: 22, cursor: 'pointer',
  background: 'var(--bg-card)', color: 'var(--text)', display: 'grid', placeItems: 'center', fontSize: 20, textDecoration: 'none',
}
const flechaAtras = <span aria-hidden>←</span>
