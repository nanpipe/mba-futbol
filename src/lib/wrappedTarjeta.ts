// ── Tarjeta para compartir del Wrapped ──────────────────────────────────────
//
// Cada historia se puede compartir como imagen 1080×1920 (el formato de
// historia de WhatsApp e Instagram). Se dibuja a mano en un <canvas> en vez de
// "fotografiar" el HTML: sin dependencias, y el resultado es igual en todos los
// celulares.
//
// La foto del partido viene del bucket público, que responde con CORS abierto;
// se pide con `crossOrigin = 'anonymous'` para que el canvas no quede
// "contaminado" y `toBlob` funcione (misma razón que en el reencuadre de
// fotos del historial). Si la foto no carga, la tarjeta sale sin ella.

export interface TarjetaSpec {
  kicker: string
  titulo: string
  /** Un número o marcador gigante (opcional). */
  grande?: string
  lineas?: string[]
  foto?: string | null
  podio?: { username: string; n: string }[]
  colores: [string, string]
  pie: string
  /** SVG de la mascota de la historia (el que está en pantalla), para pegarlo quieto. */
  mascotaSvg?: string | null
}

const W = 1080
const H = 1920
const M = 90

function cargarImagen(url: string): Promise<HTMLImageElement | null> {
  return new Promise(res => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => res(img)
    img.onerror = () => res(null)
    img.src = url
    setTimeout(() => res(null), 6000)
  })
}

/** Parte un texto en líneas que quepan en `ancho`. */
function partir(ctx: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const out: string[] = []
  for (const parrafo of texto.split('\n')) {
    let linea = ''
    for (const palabra of parrafo.split(' ')) {
      const prueba = linea ? `${linea} ${palabra}` : palabra
      if (ctx.measureText(prueba).width > ancho && linea) { out.push(linea); linea = palabra }
      else linea = prueba
    }
    out.push(linea)
  }
  return out
}

export async function dibujarTarjeta(s: TarjetaSpec): Promise<Blob | null> {
  const c = await pintarTarjeta(s)
  if (!c) return null
  // Si el navegador marca el lienzo como "contaminado" por el SVG (Safari a
  // veces lo hace), toBlob revienta: se repite la tarjeta sin la mascota.
  try {
    return await new Promise<Blob | null>((res, rej) => {
      try { c.toBlob(b => res(b), 'image/png') } catch (e) { rej(e) }
    })
  } catch {
    return s.mascotaSvg ? dibujarTarjeta({ ...s, mascotaSvg: null }) : null
  }
}

/** Carga el SVG de una mascota como imagen (o null si no se puede). */
export function imagenDeSvg(svgHtml: string): Promise<HTMLImageElement | null> {
  const svg = svgHtml.includes('xmlns=') ? svgHtml : svgHtml.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
  return cargarImagen('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg))
}

/** La tarjeta dibujada en un canvas 1080×1920 (la usan la imagen y el video). */
export async function pintarTarjeta(s: TarjetaSpec): Promise<HTMLCanvasElement | null> {
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const ctx = c.getContext('2d')
  if (!ctx) return null

  // Las letras tienen que estar cargadas antes de dibujar, o sale la de
  // respaldo del sistema.
  try { await Promise.all([document.fonts.load('120px "Bebas Neue"'), document.fonts.ready]) } catch { /* sigue con lo que haya */ }
  const display = '"Bebas Neue", Impact, sans-serif'
  const ui = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif'

  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, s.colores[0]); g.addColorStop(1, s.colores[1])
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  // La mascota va abajo a la derecha, debajo del texto: se dibuja primero.
  // Un <svg> sacado del DOM no trae xmlns y como imagen no carga sin él.
  if (s.mascotaSvg) {
    const img = await imagenDeSvg(s.mascotaSvg)
    if (img) {
      ctx.save()
      ctx.globalAlpha = 0.95
      ctx.drawImage(img, W - 440, H - 560, 380, 380)
      ctx.restore()
    }
  }

  // El contenido se dibuja en un lienzo aparte, desde arriba, y después se
  // pega centrado en el vertical: así una tarjeta con poco texto no queda
  // con media imagen vacía abajo.
  const final = ctx
  const capa = document.createElement('canvas')
  capa.width = W; capa.height = H
  const c2 = capa.getContext('2d')
  if (!c2) return null
  {
    const ctx = c2
    let y = 80
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.font = `600 40px ${ui}`
    for (const l of partir(ctx, s.kicker.toUpperCase(), W - 2 * M)) { ctx.fillText(l, M, y); y += 54 }
    y += 20

    ctx.fillStyle = '#ffffff'
    ctx.font = `110px ${display}`
    for (const l of partir(ctx, s.titulo.toUpperCase(), W - 2 * M)) { ctx.fillText(l, M, y + 90); y += 110 }
    y += 40

    if (s.grande) {
      ctx.font = `300px ${display}`
      ctx.fillText(s.grande, M, y + 250)
      y += 300
    }

    if (s.foto) {
      const img = await cargarImagen(s.foto)
      if (img) {
        const fw = W - 2 * M, fh = Math.round(fw * 9 / 16)
        const esc = Math.max(fw / img.width, fh / img.height)
        const sw = fw / esc, sh = fh / esc
        ctx.save()
        ctx.beginPath()
        // roundRect llegó a Safari en la 16: en uno más viejo, esquinas rectas.
        if (typeof ctx.roundRect === 'function') ctx.roundRect(M, y, fw, fh, 36)
        else ctx.rect(M, y, fw, fh)
        ctx.clip()
        ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, M, y, fw, fh)
        ctx.restore()
        y += fh + 50
      }
    }

    if (s.podio?.length) {
      const medallas = ['🥇', '🥈', '🥉']
      for (let i = 0; i < s.podio.length; i++) {
        const p = s.podio[i]
        ctx.font = `90px ${ui}`
        ctx.fillText(medallas[i] ?? `${i + 1}.`, M, y + 90)
        ctx.font = `700 70px ${ui}`
        ctx.fillText(p.username, M + 130, y + 80)
        ctx.font = `600 54px ${ui}`
        ctx.fillStyle = 'rgba(255,255,255,0.8)'
        const w = ctx.measureText(p.n).width
        ctx.fillText(p.n, W - M - w, y + 78)
        ctx.fillStyle = '#ffffff'
        y += 140
      }
      y += 20
    }

    if (s.lineas?.length) {
      ctx.font = `500 50px ${ui}`
      for (const t of s.lineas) {
        for (const l of partir(ctx, t, W - 2 * M)) {
          if (y > H - 300) break
          ctx.fillText(l, M, y + 50); y += 68
        }
        y += 24
      }
    }

    const usado = Math.min(y + 40, H - 260)
    const arriba = Math.max(120, Math.round((H - 200 - usado) / 2))
    final.drawImage(capa, 0, 0, W, usado, 0, arriba, W, usado)
  }

  final.fillStyle = 'rgba(255,255,255,0.7)'
  final.font = `600 38px ${ui}`
  final.fillText(s.pie, M, H - 110)
  return c
}

/**
 * Compartir con la hoja nativa del celular; si no se puede (escritorio,
 * navegador viejo), se descarga la imagen.
 */
export async function compartirTarjeta(s: TarjetaSpec, nombre: string): Promise<'compartida' | 'descargada' | 'cancelada' | 'error'> {
  const blob = await dibujarTarjeta(s)
  if (!blob) return 'error'
  const file = new File([blob], `${nombre}.png`, { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] })
      return 'compartida'
    } catch (e) {
      return (e as Error)?.name === 'AbortError' ? 'cancelada' : 'error'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = `${nombre}.png`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  return 'descargada'
}
