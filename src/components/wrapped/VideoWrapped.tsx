'use client'

// Ventana que graba el video del Wrapped y después deja compartirlo.
// Va en un portal al <body>: dentro de la página de historias quedaría
// debajo de capas con animación (la trampa del stacking context).

import { useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Mascota, type MascotaId } from './mascotas'
import { grabarVideo, compartirVideo, type EscenaVideo, type VideoListo } from '@/lib/wrappedVideo'
import type { TarjetaSpec } from '@/lib/wrappedTarjeta'

/** El SVG de una mascota como texto, renderizándola fuera de pantalla. */
export function svgDeMascota(id: MascotaId): string | null {
  try {
    const div = document.createElement('div')
    const root = createRoot(div)
    flushSync(() => root.render(<Mascota id={id} size={380} />))
    const html = div.innerHTML
    root.unmount()
    const i = html.indexOf('<svg')
    return i >= 0 ? html.slice(i) : null
  } catch { return null }
}

export function VideoWrapped({ escenas, audio, nombre, onCerrar }: {
  escenas: { tarjeta: TarjetaSpec; mascota: MascotaId | null; emoji?: string }[]
  audio: () => MediaStream | null
  nombre: string
  onCerrar: () => void
}) {
  const lienzo = useRef<HTMLCanvasElement | null>(null)
  const cancelado = useRef(false)
  const [fase, setFase] = useState<'preparando' | 'grabando' | 'listo' | 'error'>('preparando')
  const [progreso, setProgreso] = useState(0)
  const [video, setVideo] = useState<VideoListo | null>(null)
  const [url, setUrl] = useState('')
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    cancelado.current = false
    let vivo = true
    ;(async () => {
      // Las mascotas se convierten a SVG acá, en otra vuelta del event loop:
      // dentro del efecto React no deja montar ni desmontar raíces.
      await new Promise(r => setTimeout(r, 0))
      if (!vivo) return
      const lista: EscenaVideo[] = escenas.map(e => ({ tarjeta: e.tarjeta, emoji: e.emoji, mascotaSvg: e.mascota ? svgDeMascota(e.mascota) : null }))
      let ultimo = 0
      const v = await grabarVideo({
        escenas: lista,
        audio: audio(),
        lienzo: lienzo.current!,
        cancelado: () => cancelado.current,
        alProgreso: (k, f) => {
          // Sin re-render en cada cuadro: solo cuando el porcentaje cambia.
          const pct = Math.round(k * 100)
          if (pct !== ultimo || f !== 'grabando') { ultimo = pct; if (vivo) { setFase(f); setProgreso(pct) } }
        },
      }).catch(() => null)
      if (!vivo) return
      if (!v) { if (!cancelado.current) setFase('error'); return }
      setVideo(v)
      setUrl(URL.createObjectURL(v.blob))
      setFase('listo')
    })()
    return () => { vivo = false; cancelado.current = true }
    // Se graba una vez al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const compartir = async (soloGuardar: boolean) => {
    if (!video) return
    setAviso('')
    const r = await compartirVideo(video, nombre, soloGuardar)
    if (r === 'descargada') setAviso('Video guardado ✓')
    else if (r === 'error') setAviso('No se pudo compartir. Prueba con "Guardar".')
  }

  const boton: React.CSSProperties = { minHeight: 52, padding: '0 22px', borderRadius: 999, border: 'none', fontSize: 17, fontWeight: 800, cursor: 'pointer' }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Tu video del Wrapped" style={{
      position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.92)', color: '#fff',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14,
      padding: 'max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom))',
    }}>
      <div style={{ fontFamily: '"Bebas Neue", Impact, sans-serif', fontSize: 30, letterSpacing: 1 }}>
        {fase === 'listo' ? '🎬 ¡Tu video está listo!' : fase === 'error' ? 'No se pudo armar el video' : '🎬 Armando tu video…'}
      </div>

      {/* Vista previa: mientras graba se ve el lienzo; al terminar, el video. */}
      <div style={{ height: 'min(56dvh, 520px)', aspectRatio: '9 / 16', borderRadius: 16, overflow: 'hidden', background: '#111', boxShadow: '0 10px 40px rgba(0,0,0,0.6)' }}>
        <canvas ref={lienzo} style={{ width: '100%', height: '100%', display: fase === 'listo' ? 'none' : 'block' }} />
        {fase === 'listo' && url && (
          <video src={url} controls playsInline autoPlay loop style={{ width: '100%', height: '100%', display: 'block', objectFit: 'cover' }} />
        )}
      </div>

      {(fase === 'preparando' || fase === 'grabando') && (
        <div style={{ width: 'min(100%, 320px)', textAlign: 'center' }}>
          <div style={{ height: 8, borderRadius: 4, background: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${fase === 'preparando' ? progreso * 0.15 : 15 + progreso * 0.85}%`, background: '#fff', transition: 'width 0.2s linear' }} />
          </div>
          <div style={{ fontSize: 14, opacity: 0.8, marginTop: 8 }}>
            {fase === 'preparando' ? 'Preparando las tarjetas…' : 'Grabando con música. No cierres esta pantalla.'}
          </div>
        </div>
      )}

      {fase === 'error' && (
        <p style={{ fontSize: 15, opacity: 0.85, textAlign: 'center', maxWidth: 320 }}>
          Este navegador no deja grabar video. Comparte las tarjetas una por una, o prueba desde Chrome o Safari actualizados.
        </p>
      )}

      {fase === 'listo' && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button onClick={() => compartir(false)} style={{ ...boton, background: '#fff', color: '#111' }}>↗ Compartir video</button>
          <button onClick={() => compartir(true)} style={{ ...boton, background: 'transparent', color: '#fff', border: '2px solid #fff' }}>⬇ Guardar</button>
        </div>
      )}
      {aviso && <div style={{ fontSize: 14 }}>{aviso}</div>}

      <button onClick={() => { cancelado.current = true; onCerrar() }} style={{ ...boton, minHeight: 44, background: 'transparent', color: 'rgba(255,255,255,0.8)', fontWeight: 600, fontSize: 16 }}>
        {fase === 'listo' || fase === 'error' ? 'Cerrar' : 'Cancelar'}
      </button>
    </div>,
    document.body,
  )
}
