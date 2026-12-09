// ── Video del MBA Wrapped ───────────────────────────────────────────────────
//
// Arma un video vertical (720×1280) con las tarjetas del Wrapped, una tras
// otra con transiciones, la mascota bailando y la música de fondo. Todo en el
// celular: se dibuja cuadro a cuadro en un <canvas>, `captureStream` lo
// convierte en video, se le suma la pista de la música (Web Audio →
// MediaStreamDestination) y `MediaRecorder` lo graba. Graba en tiempo real:
// un video de 30 s tarda 30 s.
//
// Formato: MP4 si el navegador lo graba (Safari siempre; Chrome desde la
// 126), si no WebM. WhatsApp e Instagram se llevan mejor con MP4.

import { pintarTarjeta, imagenDeSvg, type TarjetaSpec } from './wrappedTarjeta'

export interface EscenaVideo {
  tarjeta: TarjetaSpec
  mascotaSvg: string | null
  /** Emoji gigante que gira de fondo, como el sticker de la historia. */
  emoji?: string
}

export interface VideoListo { blob: Blob; ext: 'mp4' | 'webm'; tipo: string }

const W = 720
const H = 1280
const K = W / 1080                 // de la tarjeta (1080×1920) al video
const DUR = 2400                   // ms por tarjeta
const DUR_ULTIMA = 3800
const TRANS = 480                  // ms de transición

const TIPOS = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
]

function tipoSoportado(): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  for (const t of TIPOS) {
    try { if (MediaRecorder.isTypeSupported(t)) return t } catch { /* sigue */ }
  }
  return null
}

export function puedeGrabarVideo(): boolean {
  if (typeof document === 'undefined') return false
  const c = document.createElement('canvas') as HTMLCanvasElement & { captureStream?: unknown }
  return typeof c.captureStream === 'function' && tipoSoportado() != null
}

/** ¿El navegador deja leer el lienzo después de dibujar esta imagen? (Safari viejo y SVG.) */
function limpia(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement('canvas')
    c.width = 4; c.height = 4
    const x = c.getContext('2d')!
    x.drawImage(img, 0, 0, 4, 4)
    x.getImageData(0, 0, 1, 1)
    return true
  } catch { return false }
}

const salida = (t: number) => 1 - Math.pow(1 - t, 3)
const rebote = (t: number) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2) }
const lim = (t: number) => Math.max(0, Math.min(1, t))

export async function grabarVideo(op: {
  escenas: EscenaVideo[]
  audio: MediaStream | null
  lienzo: HTMLCanvasElement
  alProgreso: (k: number, fase: 'preparando' | 'grabando') => void
  cancelado: () => boolean
}): Promise<VideoListo | null> {
  const tipo = tipoSoportado()
  if (!tipo || !op.escenas.length) return null

  // 1. Las tarjetas se pintan antes (sin mascota: la mascota va aparte, animada).
  const tarjetas: HTMLCanvasElement[] = []
  const mascotas: (HTMLImageElement | null)[] = []
  for (let i = 0; i < op.escenas.length; i++) {
    if (op.cancelado()) return null
    const e = op.escenas[i]
    const c = await pintarTarjeta({ ...e.tarjeta, mascotaSvg: null })
    if (!c) continue
    tarjetas.push(c)
    const m = e.mascotaSvg ? await imagenDeSvg(e.mascotaSvg) : null
    mascotas.push(m && limpia(m) ? m : null)
    op.alProgreso((i + 1) / op.escenas.length, 'preparando')
  }
  if (!tarjetas.length) return null

  const lienzo = op.lienzo
  lienzo.width = W; lienzo.height = H
  const ctx = lienzo.getContext('2d')
  if (!ctx) return null

  const duraciones = tarjetas.map((_, i) => (i === tarjetas.length - 1 ? DUR_ULTIMA : DUR))
  const inicios: number[] = []
  let total = 0
  for (const d of duraciones) { inicios.push(total); total += d }

  const dibujarCarta = (i: number, t: number) => {
    // "Ken Burns": un acercamiento lento mientras la tarjeta está en pantalla.
    const z = 1 + 0.045 * lim(t / duraciones[i])
    ctx.save()
    ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2)
    ctx.drawImage(tarjetas[i], 0, 0, W, H)
    const emoji = op.escenas[i]?.emoji
    if (emoji) {
      ctx.save()
      ctx.globalAlpha = 0.22
      ctx.translate(W * 0.78, H * 0.2)
      ctx.rotate(Math.sin(t / 1000 * 1.4) * 0.25 + t / 9000)
      ctx.font = '300px -apple-system, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(emoji, 0, 0)
      ctx.restore()
    }
    const m = mascotas[i]
    if (m) {
      const pop = rebote(lim((t - TRANS * 0.6) / 450))
      const s = 380 * K * Math.max(0, pop)
      const cx = (1080 - 250) * K, cy = (1920 - 370) * K + Math.sin(t / 1000 * Math.PI * 2 * 1.5) * 12
      ctx.translate(cx, cy)
      ctx.rotate(Math.sin(t / 1000 * Math.PI * 2 * 0.9) * 0.09)
      ctx.drawImage(m, -s / 2, -s / 2, s, s)
    }
    ctx.restore()
  }

  const barras = (i: number, t: number) => {
    const n = tarjetas.length, gap = 4, x0 = 14, ancho = (W - 2 * x0 - gap * (n - 1)) / n
    for (let k = 0; k < n; k++) {
      const x = x0 + k * (ancho + gap)
      ctx.fillStyle = 'rgba(255,255,255,0.3)'
      ctx.fillRect(x, 14, ancho, 4)
      const lleno = k < i ? 1 : k === i ? lim(t / duraciones[i]) : 0
      ctx.fillStyle = '#fff'
      ctx.fillRect(x, 14, ancho * lleno, 4)
    }
  }

  const cuadro = (ms: number) => {
    let i = inicios.findIndex((s, k) => ms >= s && ms < s + duraciones[k])
    if (i < 0) i = tarjetas.length - 1
    const t = ms - inicios[i]
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    const k = i > 0 ? salida(lim(t / TRANS)) : 1
    if (k < 1) {
      // Transición: cuatro estilos que se turnan.
      const prev = i - 1, tp = duraciones[prev] + t
      switch (i % 4) {
        case 1: { // empuje lateral
          ctx.save(); ctx.translate(-W * 0.35 * k, 0); dibujarCarta(prev, tp); ctx.fillStyle = `rgba(0,0,0,${0.5 * k})`; ctx.fillRect(0, 0, W, H); ctx.restore()
          ctx.save(); ctx.translate(W * (1 - k), 0); dibujarCarta(i, t); ctx.restore()
          break
        }
        case 2: { // sube desde abajo
          ctx.save(); ctx.translate(0, -H * 0.2 * k); dibujarCarta(prev, tp); ctx.restore()
          ctx.save(); ctx.translate(0, H * (1 - k)); dibujarCarta(i, t); ctx.restore()
          break
        }
        case 3: { // giro con zoom
          dibujarCarta(prev, tp)
          ctx.save(); ctx.globalAlpha = k
          ctx.translate(W / 2, H / 2); ctx.rotate((1 - k) * -0.35); const z = 0.55 + 0.45 * k; ctx.scale(z, z); ctx.translate(-W / 2, -H / 2)
          dibujarCarta(i, t); ctx.restore()
          break
        }
        default: { // golpe de zoom
          dibujarCarta(prev, tp)
          ctx.save(); ctx.globalAlpha = k
          ctx.translate(W / 2, H / 2); const z = 1.3 - 0.3 * k; ctx.scale(z, z); ctx.translate(-W / 2, -H / 2)
          dibujarCarta(i, t); ctx.restore()
        }
      }
    } else {
      dibujarCarta(i, t)
    }
    // Destello blanco al entrar cada tarjeta.
    if (i > 0 && t < 220) { ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - t / 220)})`; ctx.fillRect(0, 0, W, H) }
    barras(i, t)
  }

  // 2. Grabar.
  cuadro(0)
  const video = (lienzo as HTMLCanvasElement & { captureStream: (fps?: number) => MediaStream }).captureStream(30)
  const pistas = [...video.getVideoTracks(), ...(op.audio?.getAudioTracks() ?? [])]
  const flujo = new MediaStream(pistas)
  let rec: MediaRecorder
  try {
    rec = new MediaRecorder(flujo, { mimeType: tipo, videoBitsPerSecond: 3_500_000, audioBitsPerSecond: 128_000 })
  } catch {
    try { rec = new MediaRecorder(flujo) } catch { return null }
  }
  const partes: Blob[] = []
  rec.ondataavailable = e => { if (e.data && e.data.size) partes.push(e.data) }
  const fin = new Promise<void>(res => { rec.onstop = () => res() })
  rec.start(500)

  await new Promise<void>(res => {
    const t0 = performance.now()
    const paso = () => {
      const ms = performance.now() - t0
      if (op.cancelado()) { res(); return }
      cuadro(Math.min(ms, total - 1))
      op.alProgreso(lim(ms / total), 'grabando')
      if (ms >= total + 150) { res(); return }
      requestAnimationFrame(paso)
    }
    requestAnimationFrame(paso)
  })
  rec.stop()
  await fin
  video.getVideoTracks().forEach(t => t.stop())
  if (op.cancelado() || !partes.length) return null

  const real = rec.mimeType || tipo
  const blob = new Blob(partes, { type: real.split(';')[0] })
  return { blob, ext: real.includes('mp4') ? 'mp4' : 'webm', tipo: real.split(';')[0] }
}

/** Hoja nativa de compartir con el video; si no se puede, se descarga. */
export async function compartirVideo(v: VideoListo, nombre: string, soloGuardar = false): Promise<'compartida' | 'descargada' | 'cancelada' | 'error'> {
  const file = new File([v.blob], `${nombre}.${v.ext}`, { type: v.tipo })
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
  if (!soloGuardar && nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file] }); return 'compartida' }
    catch (e) { return (e as Error)?.name === 'AbortError' ? 'cancelada' : 'error' }
  }
  const url = URL.createObjectURL(v.blob)
  const a = document.createElement('a')
  a.href = url; a.download = `${nombre}.${v.ext}`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return 'descargada'
}
