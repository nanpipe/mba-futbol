'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import type { WJugador, WClub, WPartidoRef, WConteo } from '@/lib/wrapped'
import { compartirTarjeta, type TarjetaSpec } from '@/lib/wrappedTarjeta'
import { Mascota, type MascotaId } from '@/components/wrapped/mascotas'
import { DEV, NEQUI_DESARROLLADOR, VALOR_CHELA } from '@/lib/wrappedDev'
import { MusicaWrapped } from '@/lib/wrappedMusica'
import { puedeGrabarVideo } from '@/lib/wrappedVideo'
import { VideoWrapped } from '@/components/wrapped/VideoWrapped'

// ── MBA Wrapped: historias del año ──────────────────────────────────────────
//
// Avanzan solas (10–17 s según el texto), con botón de pausa; tocando, tercio
// izquierdo atrás y el resto adelante (como Instagram). Cada historia lleva su
// botón de compartir, que dibuja una imagen 1080×1920 (lib/wrappedTarjeta.ts),
// y al final se puede armar un video con todas (lib/wrappedVideo.ts).
//
// Los cálculos viven en lib/wrapped.ts; acá van las frases. El tono lo pidió
// el club: "todo vale, el que haga bromas soporta".

interface Datos {
  anio: number
  publico: boolean
  es_admin: boolean
  esMBA: boolean
  clubNombre: string
  yo: WJugador | null
  club: WClub
  jugadores?: string[]
}

interface Historia {
  key: string
  colores: [string, string]
  cuerpo: React.ReactNode
  tarjeta: Omit<TarjetaSpec, 'colores' | 'pie'>
  /** Sticker gigante de fondo (y el confeti, si hay). Emojis: grandes y a color, sin imágenes que bajar. */
  emoji?: string
  confeti?: boolean
  /** Mascota animada arriba del título (una o dos). */
  mascota?: MascotaId | MascotaId[]
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
/** "martes 12 de agosto", armado a mano (sin toLocaleString: ver skill ui-movil). */
function fechaLarga(f: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f)
  if (!m) return f
  const dia = DIAS[new Date(`${f}T00:00:00Z`).getUTCDay()]
  return `${dia} ${Number(m[3])} de ${MESES[Number(m[2]) - 1]}`
}
const fmt = (n: number) => n.toFixed(2)
/** 49310 → "49.310", a mano (toLocaleString cambia entre servidor y celular). */
const puntos = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/** Reloj en vivo: minutos (y segundos) desde que la app salió al aire. */
function EnElAire({ desde }: { desde: string }) {
  const [ahora, setAhora] = useState<number | null>(null)
  useEffect(() => {
    setAhora(Date.now())
    const t = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  if (ahora == null) return <>…</>
  const seg = Math.max(0, Math.floor((ahora - Date.parse(desde)) / 1000))
  return <>{puntos(Math.floor(seg / 60))} minutos y {seg % 60} s</>
}

function CopiarNequi() {
  const [ok, setOk] = useState(false)
  return (
    <button
      onClick={async e => {
        e.stopPropagation()   // si no, el toque también pasa de historia
        try { await navigator.clipboard.writeText(NEQUI_DESARROLLADOR.replace(/\s/g, '')); setOk(true); setTimeout(() => setOk(false), 2000) } catch { /* sin portapapeles */ }
      }}
      style={{ minHeight: 44, padding: '0 20px', borderRadius: 999, border: '2px solid #fff', background: 'rgba(255,255,255,0.15)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', margin: '4px 0 14px' }}
    >
      {ok ? '✓ Copiado' : '📋 Copiar número'}
    </button>
  )
}
const signo = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)}`

// Historias con mucho texto: mascota más chica para que entren sin desplazar.
const LARGAS = new Set(['chela', 'detras', 'puntaje', 'factos', 'la-app', 'gente', 'cierre', 'amuleto'])

// Confeti fijo (no aleatorio en cada render: con Math.random el servidor y el
// navegador pintarían distinto y React se queja de la hidratación).
const CONFETI = Array.from({ length: 16 }, (_, k) => ({
  x: (k * 37) % 100,
  t: 22 + ((k * 13) % 26),
  d: 5 + ((k * 7) % 6),
  r: -((k * 1.3) % 8),
  e: ['🎉', '✨', '⚽', '🎊', '⭐', '💥'][k % 6],
}))

const PALETA: [string, string][] = [
  ['#0f2d1a', '#14532d'], ['#1e1b4b', '#4c1d95'], ['#450a0a', '#9a3412'], ['#082f49', '#0369a1'],
  ['#1c1917', '#57534e'], ['#3b0764', '#be185d'], ['#052e16', '#166534'], ['#422006', '#a16207'],
]

// ── Piezas de la pantalla ───────────────────────────────────────────────────

function Kicker({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', opacity: 0.8, marginBottom: 14 }}>{children}</div>
}
function Titulo({ children }: { children: React.ReactNode }) {
  return <h2 className="display" style={{ fontSize: 46, lineHeight: 1, letterSpacing: '0.02em', marginBottom: 18 }}>{children}</h2>
}
/** Un número que cuenta desde 0 al aparecer. Lo que no es número se muestra tal cual. */
function Contador({ valor }: { valor: string }) {
  const m = /^(\d+)(.*)$/.exec(valor)
  const meta = m ? Number(m[1]) : null
  const [n, setN] = useState(meta == null ? 0 : 0)
  const raf = useRef(0)
  useEffect(() => {
    if (meta == null) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(meta); return }
    const t0 = performance.now(), dur = Math.min(1400, 500 + meta * 25)
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0) / dur)
      setN(Math.round(meta * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf.current = requestAnimationFrame(paso)
    }
    raf.current = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf.current)
  }, [meta])
  return <>{meta == null ? valor : `${n}${m![2]}`}</>
}
function Grande({ children, temblor, chico }: { children: React.ReactNode; temblor?: boolean; chico?: boolean }) {
  return (
    <div className="display" style={{ fontSize: chico ? 84 : 120, lineHeight: 0.9, margin: chico ? '4px 0 8px' : '8px 0 16px' }}>
      <span className={temblor ? 'w-temblor' : 'w-grande'} style={{ display: 'inline-block' }}>
        {typeof children === 'string' || typeof children === 'number' ? <Contador valor={String(children)} /> : children}
      </span>
    </div>
  )
}
function Texto({ children }: { children: React.ReactNode }) {
  return <p style={{ fontSize: 19, lineHeight: 1.45, marginBottom: 12, opacity: 0.95 }}>{children}</p>
}
function Foto({ url }: { url: string | null }) {
  if (!url) return null
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="Foto del partido" style={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 16, margin: '8px 0 16px', display: 'block' }} />
}
function Podio({ top, unidad }: { top: WConteo[] | { username: string; n: number | string }[]; unidad: (n: number | string) => string }) {
  const med = ['🥇', '🥈', '🥉']
  return (
    <ol className="w-podio" style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
      {top.map((p, i) => (
        <li key={p.username} className={i === 0 ? 'w-oro' : undefined} style={{
          display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', borderRadius: 16,
          background: i === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)',
        }}>
          <span style={{ fontSize: i === 0 ? 38 : 30 }}>{med[i]}</span>
          <span style={{ flex: 1, minWidth: 0, fontSize: i === 0 ? 24 : 20, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.username}</span>
          <span style={{ fontSize: 17, opacity: 0.85, whiteSpace: 'nowrap' }}>{unidad(p.n)}</span>
        </li>
      ))}
    </ol>
  )
}
/** Tú y el otro, con avatares, y el símbolo de la relación en el medio. */
function IconoPausa({ pausado, size = 16 }: { pausado: boolean; size?: number }) {
  // Dibujado y no con ⏸/▶: según la fuente del teléfono el ⏸ sale como una sola barra.
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden style={{ display: 'block' }}>
      {pausado
        ? <path d="M3 1.5 L14 8 L3 14.5 Z" fill="currentColor" />
        : <><rect x="2.5" y="1.5" width="4" height="13" rx="1" fill="currentColor" /><rect x="9.5" y="1.5" width="4" height="13" rx="1" fill="currentColor" /></>}
    </svg>
  )
}

function Pareja({ yo, otro, simbolo }: { yo: { username: string; avatar_url: string | null }; otro: { username: string; avatar_url: string | null }; simbolo: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '6px 0 10px' }}>
      <div style={{ textAlign: 'center', width: 76 }}>
        <PlayerAvatar url={yo.avatar_url} username={yo.username} size={64} borderColor="#fff" />
        <div style={{ fontSize: 13, marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>tú</div>
      </div>
      <span className="w-grande" style={{ fontSize: 34 }}>{simbolo}</span>
      <div style={{ textAlign: 'center', width: 76 }}>
        <PlayerAvatar url={otro.avatar_url} username={otro.username} size={64} borderColor="#fff" />
        <div style={{ fontSize: 13, marginTop: 4, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{otro.username}</div>
      </div>
    </div>
  )
}

function Curva({ serie }: { serie: number[] }) {
  if (serie.length < 2) return null
  const min = Math.min(...serie), max = Math.max(...serie)
  const rango = max - min || 1
  const pts = serie.map((v, i) => `${(i / (serie.length - 1)) * 300},${90 - ((v - min) / rango) * 80}`).join(' ')
  return (
    <svg viewBox="0 0 300 100" style={{ width: '100%', height: 120, margin: '8px 0 16px' }} aria-hidden>
      <polyline points={pts} fill="none" stroke="#fff" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

const marcador = (p: WPartidoRef) => (p.mios != null && p.suyos != null ? `${p.mios}–${p.suyos}` : '')
const resultadoTxt = (p: WPartidoRef) =>
  p.resultado === 'ganó' ? `Ganaste ${marcador(p)}` : p.resultado === 'perdió' ? `Perdiste ${marcador(p)}` : p.resultado === 'empató' ? `Empataste ${marcador(p)}` : 'Jugaste'

// ── Armado de las historias ─────────────────────────────────────────────────

function armarHistorias(d: Datos): Historia[] {
  const h: Historia[] = []
  const y = d.yo
  const anio = d.anio
  const wrapped = d.esMBA ? 'MBA Wrapped' : 'Wrapped'
  const marca = d.esMBA ? 'MBA FC' : d.clubNombre
  let i = 0
  const col = () => PALETA[i++ % PALETA.length]

  if (y) {
    h.push({
      key: 'intro', colores: col(),
      cuerpo: <>
        <Kicker>{wrapped} {anio}</Kicker>
        <Titulo>@{y.username}</Titulo>
        <Texto>Este fue tu año en la cancha. Hay datos lindos, datos feos y datos que nadie pidió.</Texto>
        <Texto>Avanza solo. Toca a la derecha para saltar, a la izquierda para volver, y con el botón de pausa (abajo) lo paras cuando quieras. Todo vale: el que haga bromas, soporta.</Texto>
      </>,
      tarjeta: { kicker: `${wrapped} ${anio}`, titulo: `@${y.username}`, lineas: ['Mi año en la cancha.'] },
    })

    if (y.primer) {
      const p = y.primer
      h.push({
        key: 'primer', colores: col(),
        cuerpo: <>
          <Kicker>Todo empezó el {fechaLarga(p.fecha)}</Kicker>
          <Titulo>Tu primer partido con la app</Titulo>
          <Foto url={p.foto_url} />
          <Texto><strong>{resultadoTxt(p)}</strong>{p.color ? `, de ${p.color}` : ''}.</Texto>
          <Texto>{p.resultado === 'perdió' ? 'Arrancaste perdiendo. Clásico.' : p.resultado === 'ganó' ? 'Debut con victoria. Ahí empezó la leyenda.' : 'Un comienzo tibio, como el café de la cancha.'}</Texto>
        </>,
        tarjeta: { kicker: `Mi primer partido · ${fechaLarga(p.fecha)}`, titulo: resultadoTxt(p), foto: p.foto_url },
      })
    }

    const decididos = y.ganados + y.perdidos + y.empatados
    // El % siempre va con los partidos al lado: "65%" solo no dice si fueron 20 o 3.
    const pctTxt = y.pct == null ? null : `${y.pct}% (${y.ganados} de ${decididos})`
    h.push({
      key: 'numeros', colores: col(),
      cuerpo: <>
        <Kicker>Tus números</Kicker>
        <Grande>{y.jugados}</Grande>
        <Titulo>partidos jugados</Titulo>
        <Texto>De los {y.partidos_club} que jugó el club. {y.jugados / Math.max(1, y.partidos_club) >= 0.8 ? 'No te pierdes una.' : y.jugados / Math.max(1, y.partidos_club) <= 0.3 ? 'Turista de lujo.' : ''}</Texto>
        <Texto><strong>{y.ganados}</strong> ganados · <strong>{y.empatados}</strong> empatados · <strong>{y.perdidos}</strong> perdidos</Texto>
        {pctTxt && <Texto>Ganaste el <strong>{pctTxt}</strong>. {y.pct! >= 60 ? 'Ganador nato.' : y.pct! <= 35 ? 'Lo importante es participar 🙃' : 'Ni fu ni fa.'}</Texto>}
      </>,
      tarjeta: { kicker: `Mi ${anio}`, titulo: 'partidos jugados', grande: String(y.jugados), lineas: [`${y.ganados} ganados · ${y.empatados} empatados · ${y.perdidos} perdidos`, ...(pctTxt ? [`Gané el ${pctTxt}`] : [])] },
    })

    if (y.goles_favor + y.goles_contra > 0) {
      h.push({
        key: 'goles', colores: col(),
        cuerpo: <>
          <Kicker>Contigo en la cancha</Kicker>
          <Titulo>Tu equipo metió</Titulo>
          <Grande>{y.goles_favor}</Grande>
          <Texto>…y se comió <strong>{y.goles_contra}</strong>. {y.goles_favor >= y.goles_contra ? 'Saldo a favor, sigue así.' : 'Algo pasa atrás, y todos sabemos qué.'}</Texto>
        </>,
        tarjeta: { kicker: 'Conmigo en la cancha', titulo: 'goles de mi equipo', grande: String(y.goles_favor), lineas: [`Y nos comimos ${y.goles_contra}.`] },
      })
    }

    if (y.peor_goleada) {
      const p = y.peor_goleada
      h.push({
        key: 'peor', colores: ['#450a0a', '#7f1d1d'],
        cuerpo: <>
          <Kicker>{fechaLarga(p.fecha)}</Kicker>
          <Titulo>El día que más te golearon</Titulo>
          <Grande temblor chico={!!p.foto_url}>{marcador(p)}</Grande>
          <Foto url={p.foto_url} />
          <Texto>{p.foto_url ? 'Ahí estás. Mírate bien.' : 'No hay foto. Por suerte.'} Ese día mejor ni hablamos.</Texto>
        </>,
        tarjeta: { kicker: fechaLarga(p.fecha), titulo: 'El día que más me golearon', grande: marcador(p), foto: p.foto_url },
      })
    }

    if (y.mejor_goleada) {
      const p = y.mejor_goleada
      h.push({
        key: 'mejor', colores: ['#052e16', '#15803d'],
        cuerpo: <>
          <Kicker>{fechaLarga(p.fecha)}</Kicker>
          <Titulo>Y el día que la rompieron</Titulo>
          <Grande chico={!!p.foto_url}>{marcador(p)}</Grande>
          <Foto url={p.foto_url} />
          <Texto>Paliza. Si quieres pide que pongan esta en el grupo cada semana.</Texto>
        </>,
        tarjeta: { kicker: fechaLarga(p.fecha), titulo: 'El día que la rompimos', grande: marcador(p), foto: p.foto_url },
      })
    }

    if (y.racha_victorias >= 2 || y.racha_asistencia >= 3) {
      h.push({
        key: 'rachas', colores: col(),
        cuerpo: <>
          <Kicker>Rachas</Kicker>
          {y.racha_victorias >= 2 && <><Grande>{y.racha_victorias}</Grande><Titulo>victorias seguidas</Titulo></>}
          {y.racha_asistencia >= 3 && <Texto>Y <strong>{y.racha_asistencia}</strong> partidos seguidos sin faltar. {y.racha_asistencia >= 8 ? 'La cancha es tu casa.' : ''}</Texto>}
        </>,
        tarjeta: { kicker: 'Mis rachas', titulo: y.racha_victorias >= 2 ? 'victorias seguidas' : 'partidos seguidos', grande: String(y.racha_victorias >= 2 ? y.racha_victorias : y.racha_asistencia), lineas: y.racha_asistencia >= 3 ? [`${y.racha_asistencia} partidos seguidos sin faltar.`] : [] },
      })
    }

    if (y.puntaje.inicio != null && y.puntaje.fin != null) {
      const dif = y.puntaje.fin - y.puntaje.inicio
      h.push({
        key: 'puntaje', colores: col(),
        cuerpo: <>
          <Kicker>Tu puntaje</Kicker>
          <Titulo>Arrancaste en {fmt(y.puntaje.inicio)} y cierras en {fmt(y.puntaje.fin)}</Titulo>
          <Curva serie={y.puntaje.serie} />
          <Texto>{dif > 0 ? `Subiste ${signo(dif)}. Vas pa' arriba.` : dif < 0 ? `Bajaste ${signo(dif)}. El 2027 es tuyo (dicen).` : 'Ni subiste ni bajaste. Estabilidad, que le llaman.'}</Texto>
          {y.puntaje.mejor && <Texto>Tu mejor día: <strong>{signo(y.puntaje.mejor.delta)}</strong> el {fechaLarga(y.puntaje.mejor.fecha)}.</Texto>}
          {y.puntaje.peor && <Texto>Tu peor día: <strong>{signo(y.puntaje.peor.delta)}</strong> el {fechaLarga(y.puntaje.peor.fecha)}.</Texto>}
        </>,
        tarjeta: { kicker: 'Mi puntaje', titulo: `${fmt(y.puntaje.inicio)} → ${fmt(y.puntaje.fin)}`, lineas: [dif >= 0 ? `Subí ${signo(dif)} este año.` : `Bajé ${signo(dif)}. El 2027 es mío.`] },
      })
    }

    if (y.reconocimientos.length) {
      const top = y.reconocimientos[0]
      h.push({
        key: 'reco', colores: col(),
        cuerpo: <>
          <Kicker>Lo que dijo el club de ti</Kicker>
          <Titulo>Tu especialidad: {top.emoji} {top.nombre}</Titulo>
          <Texto>{top.signo === 'negativo' ? 'El club habló, y no fue con cariño.' : top.n >= 3 ? 'Ya es costumbre.' : 'Por algo se empieza.'}</Texto>
          <ul style={{ listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
            {y.reconocimientos.map(r => (
              <li key={r.id} style={{ padding: '8px 12px', borderRadius: 999, background: 'rgba(255,255,255,0.14)', fontSize: 16 }}>{r.emoji} {r.nombre} ×{r.n}</li>
            ))}
          </ul>
        </>,
        tarjeta: { kicker: 'Mis reconocimientos', titulo: `${top.emoji} ${top.nombre}`, grande: `×${top.n}`, lineas: y.reconocimientos.slice(1, 5).map(r => `${r.emoji} ${r.nombre} ×${r.n}`) },
      })
    }

    const { arriba, abajo } = y.pulgares
    if (arriba + abajo > 0) {
      const r = arriba / Math.max(1, arriba + abajo)
      h.push({
        key: 'pulgares', colores: col(),
        cuerpo: <>
          <Kicker>Pulgares que recibiste</Kicker>
          <Grande>{arriba} 👍</Grande>
          <Titulo>{abajo} 👎</Titulo>
          <Texto>{r >= 0.85 ? 'Te quieren. Mucho. Sospechoso.' : r >= 0.6 ? 'Más amor que odio. Bien ahí.' : r >= 0.4 ? 'Dividiste al club como un clásico.' : 'Hay gente que no te traga. Y lo dejó por escrito.'}</Texto>
          <Texto>Anónimos, como debe ser. No preguntes quién.</Texto>
        </>,
        tarjeta: { kicker: 'Pulgares que recibí', titulo: `${abajo} 👎`, grande: `${arriba} 👍`, lineas: ['Anónimos. No pregunten.'] },
      })
    }

    if (y.socio || y.nemesis || y.victima) {
      h.push({
        key: 'gente', colores: col(),
        cuerpo: <>
          <Kicker>Tu gente</Kicker>
          {y.socio && <><Titulo>Tu socio: {y.socio.username}</Titulo><Pareja yo={y} otro={y.socio} simbolo="🤝" /><Texto>{y.socio.juntos} partidos en el mismo equipo, ganaron {y.socio.ganados}. Ya parecen matrimonio.</Texto></>}
          {y.nemesis && <><Pareja yo={y} otro={y.nemesis} simbolo="😈" /><Texto>Tu némesis: <strong>{y.nemesis.username}</strong>. Te ganó {y.nemesis.perdidas} de las {y.nemesis.de} veces que estuvo al frente.</Texto></>}
          {y.victima && <><Pareja yo={y} otro={y.victima} simbolo="🎯" /><Texto>Tu cliente: <strong>{y.victima.username}</strong>. Le ganaste {y.victima.ganadas} de {y.victima.de}.</Texto></>}
        </>,
        tarjeta: {
          kicker: 'Mi gente', titulo: y.socio ? `Socio: ${y.socio.username}` : 'Mi gente',
          lineas: [
            ...(y.socio ? [`${y.socio.juntos} partidos juntos, ganamos ${y.socio.ganados}.`] : []),
            ...(y.nemesis ? [`😈 Némesis: ${y.nemesis.username} (me ganó ${y.nemesis.perdidas} de ${y.nemesis.de})`] : []),
            ...(y.victima ? [`🎯 Mi cliente: ${y.victima.username} (le gané ${y.victima.ganadas} de ${y.victima.de})`] : []),
          ],
        },
      })
    }

    if (y.amuleto || y.pavoso) {
      h.push({
        key: 'amuleto', colores: col(),
        cuerpo: <>
          <Kicker>Ciencia de datos de camerino</Kicker>
          {y.amuleto && <><Titulo>Tu amuleto: {y.amuleto.username}</Titulo><Pareja yo={y} otro={y.amuleto} simbolo="🍀" /><Texto>Con él ganas el <strong>{y.amuleto.pct_con}%</strong> ({y.amuleto.g_con} de {y.amuleto.n_con} partidos). Sin él, el {y.amuleto.pct_sin}% ({y.amuleto.g_sin} de {y.amuleto.n_sin}).</Texto></>}
          {y.pavoso && <><div style={{ height: y.amuleto ? 10 : 0 }} /><Titulo>Tu pavoso: {y.pavoso.username}</Titulo><Pareja yo={y} otro={y.pavoso} simbolo="🐈‍⬛" /><Texto>Con él ganas el <strong>{y.pavoso.pct_con}%</strong> ({y.pavoso.g_con} de {y.pavoso.n_con}). Sin él, el {y.pavoso.pct_sin}% ({y.pavoso.g_sin} de {y.pavoso.n_sin}). No es personal… o sí.</Texto></>}
        </>,
        tarjeta: {
          kicker: 'Ciencia de datos de camerino', titulo: y.amuleto ? `Amuleto: ${y.amuleto.username}` : `Pavoso: ${y.pavoso!.username}`,
          lineas: [
            ...(y.amuleto ? [`🍀 Con ${y.amuleto.username} gano el ${y.amuleto.pct_con}% (${y.amuleto.g_con} de ${y.amuleto.n_con}), sin él el ${y.amuleto.pct_sin}% (${y.amuleto.g_sin} de ${y.amuleto.n_sin}).`] : []),
            ...(y.pavoso ? [`🐈‍⬛ Con ${y.pavoso.username} gano el ${y.pavoso.pct_con}% (${y.pavoso.g_con} de ${y.pavoso.n_con}), sin él el ${y.pavoso.pct_sin}% (${y.pavoso.g_sin} de ${y.pavoso.n_sin}).`] : []),
          ],
        },
      })
    }

    if (y.inscripcion) {
      const ins = y.inscripcion
      const min = Math.max(1, Math.round(ins.promedio_seg / 60))
      const rapida = ins.mas_rapida_seg < 60 ? `${ins.mas_rapida_seg} segundos` : `${Math.round(ins.mas_rapida_seg / 60)} min`
      h.push({
        key: 'registro', colores: col(), emoji: '⏱️',
        cuerpo: <>
          <Kicker>Dedo en el gatillo</Kicker>
          <Titulo>Te inscribiste en promedio a los</Titulo>
          <Grande>{`${min} min`}</Grande>
          <Texto>de abrir las inscripciones. {min <= 5 ? 'Vives con la app abierta, ¿cierto?' : min <= 30 ? 'Rápido, pero no tanto.' : 'Con calma. Mucha calma.'}</Texto>
          <Texto>Tu récord: <strong>{rapida}</strong>. Ni el Wi-Fi de la cancha es tan rápido.</Texto>
        </>,
        tarjeta: { kicker: 'Me inscribí en promedio a los', titulo: 'de abrir', grande: `${min} min`, lineas: [`Récord: ${rapida}.`] },
      })
    }

    if (y.bajas > 0) {
      h.push({
        key: 'mis-bajas', colores: ['#3f1d0b', '#b45309'], emoji: '💨',
        cuerpo: <>
          <Kicker>Hablemos de compromiso</Kicker>
          <Titulo>Te inscribiste y te saliste</Titulo>
          <Grande>{`${y.bajas} ${y.bajas === 1 ? 'vez' : 'veces'}`}</Grande>
          {y.bajas_tarde > 0
            ? <Texto><strong>{y.bajas_tarde}</strong> de esas fueron el mismo día del partido, después de las 2 PM. 🍺 Ya sabes lo que eso significa.</Texto>
            : <Texto>Todas con tiempo, eso sí. Algo es algo.</Texto>}
        </>,
        tarjeta: { kicker: 'Me inscribí y me salí', titulo: y.bajas_tarde ? `${y.bajas_tarde} después de las 2 PM` : 'con tiempo, eso sí', grande: `${y.bajas}×` },
      })
    }

    const yaContados = new Set(['amuleto', 'pavoso', 'victima', 'rapido'])
    const factos = y.factos.filter(f => !yaContados.has(f.clave)).slice(0, 3)
    if (factos.length) {
      h.push({
        key: 'factos', colores: col(),
        cuerpo: <>
          <Kicker>Factos curiosos</Kicker>
          <Titulo>Cosas que no sabías de ti</Titulo>
          {factos.map(f => <Texto key={f.clave}>• {f.texto}</Texto>)}
        </>,
        tarjeta: { kicker: 'Factos curiosos', titulo: 'Cosas que no sabía de mí', lineas: factos.map(f => f.texto) },
      })
    }
  }

  // ── El club ──
  const c = d.club
  h.push({
    key: 'club', colores: col(),
    cuerpo: <>
      <Kicker>Y el club…</Kicker>
      <Grande>{c.partidos}</Grande>
      <Titulo>partidos en {anio}</Titulo>
      <Texto><strong>{c.goles}</strong> goles · <strong>{c.jugadores}</strong> jugadores distintos.</Texto>
      <Texto>Ahora sí, los premios. Que nadie llore.</Texto>
    </>,
    tarjeta: { kicker: `${marca} · ${anio}`, titulo: 'partidos', grande: String(c.partidos), lineas: [`${c.goles} goles · ${c.jugadores} jugadores`] },
  })

  // Cada podio es su categoría: "MVP del año", "Aizaga del año"… y el
  // ganador en grande (con empate, todos los que comparten el primer puesto).
  for (const p of c.podios) {
    const negativo = p.signo === 'negativo'
    const categoria = `${p.nombre.replace(/\s+del partido$/i, '')} del año`
    const ganadores = p.top.filter(t => t.n === p.top[0].n).map(t => t.username)
    const ganadorTxt = ganadores.length === 1 ? ganadores[0] : `${ganadores.slice(0, -1).join(', ')} y ${ganadores[ganadores.length - 1]}`
    h.push({
      key: `podio-${p.id}`, colores: negativo ? ['#1c1917', '#7c2d12'] : col(),
      cuerpo: <>
        <Kicker>{p.emoji} {categoria}{negativo ? ' · el premio que nadie quiere' : ''}</Kicker>
        <Titulo>{ganadorTxt}</Titulo>
        <Podio top={p.top} unidad={n => `×${n}`} />
        {negativo && <Texto>Felicitaciones. O no.</Texto>}
      </>,
      tarjeta: { kicker: `${p.emoji} ${categoria}`, titulo: ganadorTxt, podio: p.top.map(t => ({ username: t.username, n: `×${t.n}` })) },
    })
  }

  if (c.firmes.length) {
    h.push({
      key: 'firmes', colores: ['#052e16', '#0e7490'], emoji: '💪', confeti: true,
      cuerpo: <>
        <Kicker>Se inscribió y fue. Siempre.</Kicker>
        <Titulo>💪 El firme</Titulo>
        <Podio top={c.firmes} unidad={n => `${n} partidos`} />
        <Texto>{c.firmes[0].bajas === 0 ? `${c.firmes[0].username} no se salió ni una vez. Respeto.` : 'Palabra de honor (casi siempre).'}</Texto>
      </>,
      tarjeta: { kicker: 'Se inscribió y fue. Siempre.', titulo: '💪 El firme', podio: c.firmes.map(t => ({ username: t.username, n: `${t.n} partidos` })) },
    })
  }
  if (c.propio_pedo.length) {
    h.push({
      key: 'pedo', colores: ['#422006', '#a16207'], emoji: '💨',
      cuerpo: <>
        <Kicker>Se inscribió… y se salió</Kicker>
        <Titulo>💨 El propio pedo</Titulo>
        <Podio top={c.propio_pedo} unidad={n => `${n} ${Number(n) === 1 ? 'salida' : 'salidas'}`} />
        <Texto>Llegan, ocupan el cupo y se esfuman. Como un pedo.</Texto>
      </>,
      tarjeta: { kicker: 'Se inscribió… y se salió', titulo: '💨 El propio pedo', podio: c.propio_pedo.map(t => ({ username: t.username, n: `${t.n} salidas` })) },
    })
  }
  if (c.tajada.length) {
    // Con empate arriba, la canasta se reparte: nadie se salva por el abecedario.
    const pagan = c.tajada.filter(t => t.n === c.tajada[0].n).map(t => t.username)
    const quienes = pagan.length === 1 ? `${pagan[0]} paga` : `${pagan.slice(0, -1).join(', ')} y ${pagan[pagan.length - 1]} pagan`
    h.push({
      key: 'tajada', colores: ['#450a0a', '#c2410c'], emoji: '🍺',
      cuerpo: <>
        <Kicker>Se salieron el día del partido, después de las 2 PM</Kicker>
        <Titulo>🍺 La propia tajada</Titulo>
        <Podio top={c.tajada} unidad={n => `${n} ${Number(n) === 1 ? 'vez' : 'veces'}`} />
        <Texto><strong>{quienes}</strong> la canasta de cerveza en el primer partido de {anio + 1}. Está escrito. 🍻</Texto>
      </>,
      tarjeta: { kicker: 'Se salieron el día del partido después de las 2 PM', titulo: '🍺 La propia tajada', podio: c.tajada.map(t => ({ username: t.username, n: `${t.n}×` })), lineas: [`${quienes} la canasta de cerveza en el primer partido de ${anio + 1} 🍻`] },
    })
  }
  if (c.escaladores.length) {
    h.push({
      key: 'escaladores', colores: col(),
      cuerpo: <><Kicker>Los que más subieron</Kicker><Titulo>📈 En modo ascensor</Titulo><Podio top={c.escaladores} unidad={n => signo(Number(n))} /></>,
      tarjeta: { kicker: 'Los que más subieron', titulo: '📈 En modo ascensor', podio: c.escaladores.map(t => ({ username: t.username, n: signo(t.n) })) },
    })
  }
  if (c.madrugadores.length) {
    const seg = (n: number) => (n < 60 ? `${Math.round(n)} s` : n < 3600 ? `${Math.round(n / 60)} min` : `${Math.round(n / 360) / 10} h`)
    h.push({
      key: 'madrugadores', colores: col(),
      cuerpo: <><Kicker>Los más rápidos para inscribirse</Kicker><Titulo>⚡ Dedo más rápido del oeste</Titulo><Podio top={c.madrugadores} unidad={n => seg(Number(n))} /><Texto>Promedio desde que abren hasta que se anotan. Solo cuentan los que jugaron más de 10 partidos.</Texto></>,
      tarjeta: { kicker: 'Los más rápidos para inscribirse', titulo: '⚡ Dedo más rápido', podio: c.madrugadores.map(t => ({ username: t.username, n: seg(t.n) })) },
    })
  }
  if (c.mas_arriba.length) {
    h.push({
      key: 'queridos', colores: col(),
      cuerpo: <><Kicker>Los más queridos</Kicker><Titulo>👍 Pulgares arriba</Titulo><Podio top={c.mas_arriba} unidad={n => `${n} 👍`} /></>,
      tarjeta: { kicker: 'Los más queridos', titulo: '👍 Pulgares arriba', podio: c.mas_arriba.map(t => ({ username: t.username, n: `${t.n} 👍` })) },
    })
  }
  if (c.mas_abajo.length) {
    h.push({
      key: 'odiados', colores: ['#1c1917', '#450a0a'],
      cuerpo: <><Kicker>Todo vale</Kicker><Titulo>👎 Los más… comentados</Titulo><Podio top={c.mas_abajo} unidad={n => `${n} 👎`} /><Texto>El que haga bromas, soporta.</Texto></>,
      tarjeta: { kicker: 'Todo vale', titulo: '👎 Los más comentados', podio: c.mas_abajo.map(t => ({ username: t.username, n: `${t.n} 👎` })) },
    })
  }
  if (c.goleada) {
    const g = c.goleada
    h.push({
      key: 'goleada', colores: col(),
      cuerpo: <>
        <Kicker>{fechaLarga(g.fecha)}</Kicker>
        <Titulo>La goleada del año</Titulo>
        <Grande chico={!!g.foto_url}>{`${g.mios}–${g.suyos}`}</Grande>
        <Foto url={g.foto_url} />
        <Texto>Ganó {g.ganador}. Los de {g.perdedor} todavía no hablan de eso.</Texto>
      </>,
      tarjeta: { kicker: `La goleada del año · ${fechaLarga(g.fecha)}`, titulo: `Ganó ${g.ganador}`, grande: `${g.mios}–${g.suyos}`, foto: g.foto_url },
    })
  }

  // ── Detrás de la app ──
  h.push({
    key: 'la-app', colores: ['#0c4a6e', '#7c3aed'], emoji: '📲',
    cuerpo: <>
      <Kicker>Lo que pasó en la app en {anio}</Kicker>
      <Titulo>Se registraron</Titulo>
      <Grande>{c.nuevos_jugadores}</Grande>
      <Texto>jugadores nuevos. Bienvenidos al caos.</Texto>
      <Texto>🙋 <strong>{c.invitados_distintos}</strong> invitados distintos jugaron <strong>{c.invitados_jugaron}</strong> veces.</Texto>
      <Texto>⚽ Y se metieron <strong>{puntos(c.goles)}</strong> goles en {c.partidos} partidos ({(c.goles / Math.max(1, c.partidos)).toFixed(1)} por partido).</Texto>
    </>,
    tarjeta: { kicker: `${marca} · la app en ${anio}`, titulo: 'jugadores nuevos', grande: String(c.nuevos_jugadores), lineas: [`🙋 ${c.invitados_distintos} invitados jugaron ${c.invitados_jugaron} veces`, `⚽ ${puntos(c.goles)} goles en ${c.partidos} partidos`] },
  })
  // Las cifras del repo y la chela son del desarrollador: solo en su club.
  if (d.esMBA) h.push({
    key: 'detras', colores: ['#1c1917', '#c2410c'], emoji: '⚙️', confeti: true,
    cuerpo: <>
      <Kicker>Y la app, ¿no cuenta?</Kicker>
      <Titulo>El año de la app de MBA Club</Titulo>
      <Texto>⏱️ En el aire desde el 23 de marzo: <strong><EnElAire desde={DEV.desde} /></strong> (si no se cayó nunca; que sepamos, no).</Texto>
      <Texto>🚀 <strong>{puntos(DEV.cambios)}</strong> cambios publicados en {DEV.dias} días, <strong>+{puntos(DEV.lineasMas)}</strong> líneas de código y {DEV.migraciones} cambios a la base.</Texto>
      <Texto>🌙 Hora favorita para programar: las {DEV.horaFavorita > 12 ? DEV.horaFavorita - 12 : DEV.horaFavorita} {DEV.horaFavorita >= 12 ? 'PM' : 'AM'}. Y {DEV.madrugadas} cambios entre medianoche y las 5 AM. Alguien no duerme.</Texto>
      <Texto>Hey, se lo merece. 🫡 <span style={{ opacity: 0.7, fontSize: 15 }}>(datos al {DEV.corteAl})</span></Texto>
    </>,
    tarjeta: { kicker: 'La app de MBA Club · detrás de cámaras', titulo: 'cambios publicados', grande: puntos(DEV.cambios), lineas: [`${DEV.dias} días de trabajo · +${puntos(DEV.lineasMas)} líneas`, `${DEV.madrugadas} cambios entre medianoche y las 5 AM`] },
  })

  if (y) {
    const top = y.reconocimientos[0]
    h.push({
      key: 'cierre', colores: ['#0a0a0a', '#14532d'],
      cuerpo: <>
        <Kicker>Tu {anio} en una tarjeta</Kicker>
        <Titulo>@{y.username}</Titulo>
        <Texto>⚽ {y.jugados} partidos · {y.ganados} ganados</Texto>
        {y.pct != null && <Texto>📊 Gané el {y.pct}% ({y.ganados} de {y.ganados + y.perdidos + y.empatados})</Texto>}
        {top && <Texto>{top.emoji} {top.nombre} ×{top.n}</Texto>}
        {y.socio && <Texto>🤝 Socio: {y.socio.username}</Texto>}
        {y.puntaje.fin != null && <Texto>⭐ Puntaje: {fmt(y.puntaje.fin)}</Texto>}
        <Texto>Compártela y que arda el grupo. Nos vemos en {anio + 1}.</Texto>
      </>,
      tarjeta: {
        kicker: `Mi ${anio} en ${marca}`, titulo: `@${y.username}`,
        lineas: [
          `⚽ ${y.jugados} partidos · ${y.ganados} ganados`,
          ...(y.pct != null ? [`📊 Gané el ${y.pct}% (${y.ganados} de ${y.ganados + y.perdidos + y.empatados})`] : []),
          ...(top ? [`${top.emoji} ${top.nombre} ×${top.n}`] : []),
          ...(y.socio ? [`🤝 Socio: ${y.socio.username}`] : []),
          ...(y.puntaje.fin != null ? [`⭐ Puntaje: ${fmt(y.puntaje.fin)}`] : []),
        ],
      },
    })
  }

  // La última: la chela del desarrollador. Nadie lo hará, pero se intenta.
  if (d.esMBA) h.push({
    key: 'chela', colores: ['#422006', '#ca8a04'], emoji: '🍺', confeti: true,
    cuerpo: <>
      <Kicker>Un último favor</Kicker>
      <Titulo>¿Te gustó? Dónale al desarrollador pa&apos; una chela 🍺</Titulo>
      <Grande>{`$${puntos(VALOR_CHELA)}`}</Grande>
      <Texto>Nequi: <strong style={{ fontSize: 26, letterSpacing: '0.04em' }}>{NEQUI_DESARROLLADOR}</strong></Texto>
      <CopiarNequi />
      <Texto>Nadie lo va a hacer, pero lo intentamos. 😅 Nos vemos en {anio + 1}.</Texto>
    </>,
    tarjeta: { kicker: 'Si te gustó el MBA Wrapped', titulo: 'una chela pal desarrollador 🍺', grande: `$${puntos(VALOR_CHELA)}`, lineas: [`Nequi: ${NEQUI_DESARROLLADOR}`] },
  })

  // Sticker y confeti de cada historia. Los podios usan el emoji del premio.
  const DECO: Record<string, { emoji: string; confeti?: boolean }> = {
    intro: { emoji: '⚽', confeti: true }, primer: { emoji: '🎬' }, numeros: { emoji: '📊' }, goles: { emoji: '🥅' },
    peor: { emoji: '💀' }, mejor: { emoji: '🔥', confeti: true }, rachas: { emoji: '⚡' }, puntaje: { emoji: '📈' },
    reco: { emoji: '🏅' }, pulgares: { emoji: '👍' }, gente: { emoji: '🤝' }, amuleto: { emoji: '🍀' },
    factos: { emoji: '🤯' }, club: { emoji: '🏟️', confeti: true }, escaladores: { emoji: '🚀' },
    madrugadores: { emoji: '⚡' }, queridos: { emoji: '❤️', confeti: true }, odiados: { emoji: '👎' },
    goleada: { emoji: '💥', confeti: true }, cierre: { emoji: '🏆', confeti: true },
  }
  // Mascota de cada historia.
  const subio = y && y.puntaje.inicio != null && y.puntaje.fin != null ? y.puntaje.fin >= y.puntaje.inicio : true
  const queridoMasQueOdiado = y ? y.pulgares.arriba >= y.pulgares.abajo : true
  const MASCOTA: Record<string, MascotaId | MascotaId[]> = {
    intro: 'trofeo', numeros: 'balon', peor: 'llorando', mejor: 'fuego', rachas: 'fuego',
    puntaje: subio ? 'cohete' : 'llorando', reco: 'trofeo', pulgares: queridoMasQueOdiado ? 'corazon' : 'pulgarAbajo',
    amuleto: [...(y?.amuleto ? ['trebol' as const] : []), ...(y?.pavoso ? ['gatoNegro' as const] : [])],
    registro: 'cronometro', 'mis-bajas': y && y.bajas_tarde > 0 ? 'cerveza' : 'pedo',
    club: 'balon', firmes: 'musculo', pedo: 'pedo', tajada: 'cerveza', escaladores: 'cohete',
    madrugadores: 'cronometro', queridos: 'corazon', odiados: 'pulgarAbajo', goleada: 'fuego', cierre: 'trofeo',
    'la-app': 'balon', detras: 'cohete', chela: 'cerveza',
  }
  // Cada categoría trae la suya, sin repetir. El club renombra y crea
  // categorías ("La más perrota", "El salao"…), así que se busca por id y
  // por nombre; las que no coinciden con nada toman una de la bolsa que
  // nadie más esté usando.
  const POR_NOMBRE: [RegExp, MascotaId][] = [
    [/perr/, 'perro'], [/portero|arquer|guante/, 'guante'], [/defens|muro/, 'escudo'],
    [/t[eé]cnic|crack|magia/, 'diana'], [/goleador|gol\b|artiller/, 'balon'], [/mvp|mejor jugador/, 'trofeo'],
    [/desaparec|fantasma/, 'fantasma'], [/aizaga|colador/, 'colador'], [/discut|bocon|boc[oó]n|grit/, 'megafono'],
    [/salao|salado|pav|mala suerte/, 'gatoNegro'], [/tronco|patadura/, 'llorando'], [/pedo/, 'pedo'],
  ]
  const POR_ID: Record<string, MascotaId> = {
    mvp: 'trofeo', goleador: 'balon', defensa: 'escudo', portero: 'guante', tecnico: 'diana',
    desaparecido: 'fantasma', aizaga: 'colador', discutidor: 'megafono',
  }
  const BOLSA_POSITIVA: MascotaId[] = ['perro', 'cohete', 'musculo', 'fuego', 'corazon', 'trofeo', 'balon', 'diana', 'escudo', 'guante']
  const BOLSA_NEGATIVA: MascotaId[] = ['pulgarAbajo', 'llorando', 'pedo', 'gatoNegro', 'fantasma', 'colador', 'megafono']
  const mascotaPodio = new Map<string, MascotaId>()
  const usadas = new Set<MascotaId>()
  for (const p of c.podios) {
    const n = p.nombre.toLowerCase()
    const m = POR_ID[p.id] ?? POR_NOMBRE.find(([re]) => re.test(n))?.[1]
    if (m && !usadas.has(m)) { mascotaPodio.set(p.id, m); usadas.add(m) }
  }
  for (const p of c.podios) {
    if (mascotaPodio.has(p.id)) continue
    const bolsa = p.signo === 'negativo' ? BOLSA_NEGATIVA : BOLSA_POSITIVA
    const m = bolsa.find(x => !usadas.has(x)) ?? bolsa[0]
    mascotaPodio.set(p.id, m); usadas.add(m)
  }
  return h.map(x => {
    const podio = x.key.startsWith('podio-') ? c.podios.find(p => `podio-${p.id}` === x.key) : null
    const mascota = podio ? mascotaPodio.get(podio.id) : MASCOTA[x.key]
    const conMascota = { ...x, mascota: Array.isArray(mascota) && mascota.length === 0 ? undefined : mascota }
    if (x.emoji) return conMascota
    if (podio) return { ...conMascota, emoji: podio.emoji, confeti: podio.signo !== 'negativo' }
    return { ...conMascota, ...DECO[x.key] }
  })
}

// ── Pantalla ────────────────────────────────────────────────────────────────

export default function WrappedPage() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [idx, setIdx] = useState(0)
  const [compartiendo, setCompartiendo] = useState(false)
  const [haciendoVideo, setHaciendoVideo] = useState(false)
  const [conVideo, setConVideo] = useState(false)
  useEffect(() => { setConVideo(puedeGrabarVideo()) }, [])
  const [aviso, setAviso] = useState('')
  const [verComo, setVerComo] = useState('')
  // Arranca con un toque ("Dale play"): los navegadores no dejan sonar música
  // sin un gesto del usuario, y el paso automático también espera a ese toque.
  // La música no es opcional (decisión del club): no hay "sin música" ni
  // botón de silenciar. El toque de "Dale play" es solo porque el navegador
  // no deja sonar nada sin uno.
  const [empezado, setEmpezado] = useState(false)
  const [sostenido, setSostenido] = useState(false)
  // Pausa del botón: detiene el paso automático y la música hasta volver a tocarlo.
  const [pausado, setPausado] = useState(false)
  const musica = useRef<MusicaWrapped | null>(null)
  const barra = useRef<HTMLDivElement | null>(null)
  const transcurrido = useRef(0)
  const inicioToque = useRef(0)

  const cargar = useCallback(async (jugador: string) => {
    setDatos(null); setError(''); setIdx(0); transcurrido.current = 0
    try {
      const r = await fetch(`/api/wrapped${jugador ? `?jugador=${encodeURIComponent(jugador)}` : ''}`)
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error ?? 'No se pudo cargar tu Wrapped'); return }
      setDatos(d)
    } catch { setError('Error de conexión. Intenta de nuevo.') }
  }, [])

  useEffect(() => { cargar('') }, [cargar])

  const historias = useMemo(() => (datos ? armarHistorias(datos) : []), [datos])
  const actual = historias[idx]

  const ir = useCallback((d: number) => {
    transcurrido.current = 0
    setIdx(i => Math.max(0, Math.min(historias.length - 1, i + d)))
  }, [historias.length])

  const empezar = () => {
    setEmpezado(true)
    if (!musica.current) musica.current = new MusicaWrapped()
    musica.current.arrancar()
  }

  // Whoosh al cambiar de historia.
  useEffect(() => { if (empezado && idx > 0) musica.current?.whoosh() }, [idx, empezado])

  // Con la app en segundo plano: la música se pausa (si no, sigue sonando en
  // el bolsillo) y el paso automático también, porque usa requestAnimationFrame.
  useEffect(() => {
    const vis = () => {
      if (document.hidden) musica.current?.pausar()
      else if (empezado && !pausado) musica.current?.reanudar()
    }
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [empezado, pausado])
  useEffect(() => () => musica.current?.detener(), [])

  // Paso automático: cada historia dura según cuánto texto tiene (10 a 17 s).
  // Se pausa con el botón ⏸ o manteniendo el dedo encima, como en Instagram. La barra se mueve
  // tocando el DOM directo: re-renderizar la página 60 veces por segundo
  // reiniciaría las animaciones.
  useEffect(() => {
    if (!empezado || !historias.length) return
    const ultima = idx === historias.length - 1
    // innerText y no textContent: este último suma el CSS de la mascota (su
    // <style>) y toda historia salía con la duración máxima.
    const largo = ((document.querySelector('.wrapped-entra') as HTMLElement | null)?.innerText ?? '').length
    const dur = Math.min(17000, Math.max(10000, 8500 + largo * 30))
    let previo = performance.now()
    let raf = 0
    const paso = (t: number) => {
      if (!sostenido && !pausado && !compartiendo && !haciendoVideo) transcurrido.current += t - previo
      previo = t
      const k = Math.min(1, transcurrido.current / dur)
      if (barra.current) barra.current.style.width = `${k * 100}%`
      if (k >= 1 && !ultima) { ir(1); return }
      raf = requestAnimationFrame(paso)
    }
    raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf)
  }, [idx, empezado, sostenido, pausado, compartiendo, haciendoVideo, historias.length, ir])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') ir(1)
      if (e.key === 'ArrowLeft') ir(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const alternarPausa = () => {
    if (pausado) { musica.current?.reanudar(); setPausado(false) }
    else { musica.current?.pausar(); setPausado(true) }
  }

  // Video: las tarjetas personales (o las del club si no jugó) y el cierre.
  const escenasVideo = useMemo(() => {
    if (!datos) return []
    const quien = datos.yo?.username ?? (datos.esMBA ? 'mba' : 'club')
    const PERSONALES = ['intro', 'primer', 'numeros', 'goles', 'peor', 'mejor', 'rachas', 'puntaje', 'reco', 'pulgares', 'gente', 'amuleto', 'registro', 'factos']
    const elegidas = datos.yo
      ? historias.filter(x => PERSONALES.includes(x.key))
      : historias.filter(x => x.key === 'club' || x.key.startsWith('podio-')).slice(0, 8)
    const cierre = historias.find(x => x.key === 'cierre')
    return [...elegidas.slice(0, 13), ...(cierre ? [cierre] : [])].map(x => ({
      tarjeta: { ...x.tarjeta, colores: x.colores, pie: `${datos.esMBA ? 'MBA ' : ''}Wrapped ${datos.anio} · @${quien}` },
      mascota: (Array.isArray(x.mascota) ? x.mascota[0] : x.mascota) ?? null,
      emoji: x.emoji,
    }))
  }, [datos, historias])

  const abrirVideo = () => {
    // La música tiene que estar sonando: es la pista de audio del video.
    if (!musica.current) musica.current = new MusicaWrapped()
    musica.current.arrancar()
    setPausado(false)
    setHaciendoVideo(true)
  }

  const compartir = async () => {
    if (!actual || !datos) return
    setCompartiendo(true); setAviso('')
    const quien = datos.yo?.username ?? (datos.esMBA ? 'mba' : 'club')
    const mascotaSvg = document.querySelector('.w-mascota svg')?.outerHTML ?? null
    const r = await compartirTarjeta(
      { ...actual.tarjeta, colores: actual.colores, pie: `${datos.esMBA ? 'MBA ' : ''}Wrapped ${datos.anio} · @${quien}`, mascotaSvg },
      `${datos.esMBA ? 'mba-' : ''}wrapped-${datos.anio}-${actual.key}`,
    )
    setCompartiendo(false)
    if (r === 'descargada') setAviso('Imagen descargada ✓')
    else if (r === 'error') setAviso('No se pudo armar la imagen')
    if (r === 'descargada' || r === 'error') setTimeout(() => setAviso(''), 3000)
  }

  if (error) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 48 }}>🎁</div>
        <p style={{ fontSize: 17, color: 'var(--text-muted)' }}>{error}</p>
        <Link href="/" className="btn btn-ghost">Volver al inicio</Link>
      </div>
    )
  }
  if (!datos || !actual) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f2d1a' }}>
        <div className="display pulsing" style={{ fontSize: 40, color: '#fff' }}>Armando tu año…</div>
      </div>
    )
  }

  // En las pantallas finales: el botón del video.
  const botonVideo = conVideo && empezado && escenasVideo.length > 0 && (actual.key === 'cierre' || idx === historias.length - 1)

  return (
    // Cada toque revive el audio si iOS lo dejó suspendido (llamada, otra app…).
    <div className="w-bg" onPointerDownCapture={() => { if (!pausado) musica.current?.asegurar() }} style={{
      position: 'fixed', inset: 0, color: '#fff', overflow: 'hidden', userSelect: 'none',
      background: `linear-gradient(135deg, ${actual.colores[0]}, ${actual.colores[1]}, ${actual.colores[0]})`,
    }}>
      {/* Sticker gigante y confeti, detrás del texto. key = historia: se
          reinician en cada una. */}
      {actual.emoji && (
        <div key={`s-${actual.key}`} aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 0, overflow: 'hidden' }}>
          <span className="w-sticker" style={{ fontSize: 230, right: -40, top: '12%', opacity: 0.28 }}>{actual.emoji}</span>
          <span className="w-sticker" style={{ fontSize: 120, left: -24, bottom: '14%', opacity: 0.2, animationDelay: '-2.5s' }}>{actual.emoji}</span>
          {actual.confeti && CONFETI.map((c, k) => (
            <span key={k} className="w-confeti" style={{ left: `${c.x}%`, fontSize: c.t, animationDuration: `${c.d}s`, animationDelay: `${c.r}s` }}>
              {k % 3 === 0 ? actual.emoji : c.e}
            </span>
          ))}
        </div>
      )}
      <div key={`f-${idx}`} className="w-flash" aria-hidden style={{ zIndex: 4 }} />
      {/* Barras de progreso */}
      <div style={{ position: 'absolute', top: 'max(10px, env(safe-area-inset-top))', left: 12, right: 12, display: 'flex', gap: 4, zIndex: 3 }}>
        {historias.map((s, k) => (
          <div key={s.key} style={{ flex: 1, height: 3, borderRadius: 2, overflow: 'hidden', background: k < idx ? '#fff' : 'rgba(255,255,255,0.3)' }}>
            {k === idx && <div ref={barra} style={{ height: '100%', width: '0%', background: '#fff' }} />}
          </div>
        ))}
      </div>

      {pausado && (
        <div style={{ position: 'absolute', top: 'calc(max(10px, env(safe-area-inset-top)) + 70px)', left: 0, right: 0, display: 'flex', justifyContent: 'center', zIndex: 3, pointerEvents: 'none' }}>
          <span style={{ background: 'rgba(0,0,0,0.55)', padding: '4px 12px', borderRadius: 999, fontSize: 13, fontWeight: 700, letterSpacing: 1 }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><IconoPausa pausado={false} size={11} />EN PAUSA</span></span>
        </div>
      )}
      {/* Cerrar y, para admins, ver el de otro */}
      <div style={{ position: 'absolute', top: 'calc(max(10px, env(safe-area-inset-top)) + 12px)', left: 8, right: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 3, gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <Link href="/" aria-label="Cerrar" style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 26, textDecoration: 'none' }}>✕</Link>
        </div>
        {datos.es_admin && datos.jugadores && (
          <select
            value={verComo}
            onChange={e => { setVerComo(e.target.value); cargar(e.target.value) }}
            aria-label="Ver el Wrapped de"
            style={{ width: 'auto', maxWidth: 190, padding: '6px 10px', fontSize: 16, background: 'rgba(0,0,0,0.35)', color: '#fff', border: '1px solid rgba(255,255,255,0.4)', borderRadius: 10 }}
          >
            <option value="">Mi Wrapped</option>
            {datos.jugadores.map(u => <option key={u} value={u}>Ver: {u}</option>)}
          </select>
        )}
      </div>

      {/* La historia. Tocar el tercio izquierdo vuelve, el resto avanza. El
          toque se lee aquí mismo y no con botones encima, para que una
          historia larga se pueda desplazar con el dedo (desplazar no dispara
          click). */}
      <div
        key={actual.key}
        className={`wrapped-entra w-in-${idx % 5}`}
        role="button"
        tabIndex={0}
        aria-label={`Historia ${idx + 1} de ${historias.length}. Toca a la derecha para seguir, a la izquierda para volver.`}
        onPointerDown={() => { inicioToque.current = Date.now(); setSostenido(true) }}
        onPointerUp={() => setSostenido(false)}
        onPointerCancel={() => setSostenido(false)}
        onPointerLeave={() => setSostenido(false)}
        onClick={e => {
          // Un toque largo fue para pausar, no para pasar de historia.
          if (Date.now() - inicioToque.current > 350) return
          ir(e.clientX < window.innerWidth / 3 ? -1 : 1)
        }}
        style={{
          position: 'absolute', left: 0, right: 0, top: 'calc(max(10px, env(safe-area-inset-top)) + 70px)', bottom: 96,
          padding: '0 24px 24px', overflowY: 'auto', zIndex: 2, maxWidth: 560, margin: '0 auto', cursor: 'pointer',
          WebkitTapHighlightColor: 'transparent',
        }}
      >
        {/* Centrado vertical como en Spotify; si la historia es larga, crece y
            se desplaza desde arriba (margin: auto no recorta el principio). */}
        <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
          <div className="w-stagger" style={{ margin: 'auto 0' }}>
            {actual.mascota && (
              <div key={`m-${actual.key}`} className="w-mascota" style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                {(Array.isArray(actual.mascota) ? actual.mascota : [actual.mascota]).map((m, k, arr) => (
                  <Mascota key={m + k} id={m} size={actual.tarjeta.foto || LARGAS.has(actual.key) ? 110 : arr.length > 1 ? 140 : 175} />
                ))}
              </div>
            )}
            {actual.cuerpo}
          </div>
        </div>
      </div>

      {/* Arranque: el primer toque prende la música y el paso automático. */}
      {!empezado && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 5, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 12, padding: '0 24px calc(max(18px, env(safe-area-inset-bottom)) + 90px)', background: 'linear-gradient(transparent 45%, rgba(0,0,0,0.55))' }}>
          <button
            onClick={empezar}
            className="w-grande"
            style={{ minHeight: 64, padding: '0 38px', borderRadius: 999, border: 'none', background: '#fff', color: '#111', fontSize: 22, fontWeight: 800, cursor: 'pointer', boxShadow: '0 10px 40px rgba(0,0,0,0.4)' }}
          >
            ▶ Dale play 🎵
          </button>
          <span style={{ fontSize: 14, opacity: 0.85 }}>🔊 Súbele el volumen</span>
        </div>
      )}

      {/* Compartir */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(18px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, zIndex: 3 }}>
        {empezado && (
          <button
            onClick={alternarPausa}
            aria-label={pausado ? 'Seguir' : 'Pausar'}
            aria-pressed={pausado}
            style={{ minHeight: 48, minWidth: 48, padding: '0 18px', borderRadius: 999, border: '2px solid #fff', background: pausado ? '#fff' : 'rgba(0,0,0,0.35)', color: pausado ? '#111' : '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><IconoPausa pausado={pausado} />{!botonVideo && (pausado ? 'Seguir' : 'Pausa')}</span>
          </button>
        )}
        {botonVideo && (
          <button
            onClick={abrirVideo}
            className="w-grande"
            style={{ minHeight: 48, padding: '0 18px', borderRadius: 999, border: 'none', background: '#facc15', color: '#111', fontSize: 16, fontWeight: 800, cursor: 'pointer' }}
          >
            🎬 Video
          </button>
        )}
        <button
          onClick={compartir}
          disabled={compartiendo}
          style={{ minHeight: 48, padding: '0 26px', borderRadius: 999, border: 'none', background: '#fff', color: '#111', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}
        >
          {compartiendo ? 'Armando imagen…' : '↗ Compartir'}
        </button>
        {aviso && <span style={{ fontSize: 14 }}>{aviso}</span>}
      </div>

      {haciendoVideo && (
        <VideoWrapped
          escenas={escenasVideo}
          audio={() => musica.current?.flujoParaGrabar() ?? null}
          nombre={`${datos.esMBA ? 'mba-' : ''}wrapped-${datos.anio}-${datos.yo?.username ?? 'club'}`}
          onCerrar={() => setHaciendoVideo(false)}
        />
      )}
    </div>
  )
}
