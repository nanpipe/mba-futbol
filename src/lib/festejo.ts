import { sinMovimiento } from '@/hooks/useDeslizar'

/** Papelitos con los colores del club. Se borran solos. */
export function festejo() {
  if (sinMovimiento()) return
  const capa = document.createElement('div')
  capa.setAttribute('aria-hidden', 'true')
  capa.style.cssText = 'position:fixed;inset:0;z-index:90;pointer-events:none;overflow:hidden'
  document.body.append(capa)
  const colores = ['var(--primary)', 'var(--amber)', 'var(--text)']
  const alto = innerHeight, ancho = innerWidth
  const vuelos = Array.from({ length: 70 }, (_, i) => {
    const p = document.createElement('i'), lado = i % 2 ? 1 : -1
    p.style.cssText = `position:absolute;left:${lado > 0 ? 0 : 100}%;top:72%;width:${7 + Math.random() * 6}px;height:${10 + Math.random() * 8}px;border-radius:${i % 3 ? 2 : 9}px;background:${colores[i % 3]}`
    capa.append(p)
    const x = lado * ancho * (0.1 + Math.random() * 0.85), y = -alto * (0.25 + Math.random() * 0.45), giro = Math.random() * 1400 - 700
    return p.animate([
      { transform: 'translate(0,0)', opacity: 1, easing: 'cubic-bezier(.1,.8,.3,1)' },
      { transform: `translate(${x}px,${y}px) rotate(${giro}deg) rotateX(${giro}deg)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${x * 1.15}px,${alto * 0.4}px) rotate(${giro * 2}deg) rotateX(${giro * 2}deg)`, opacity: 0.9 },
    ], { duration: 1800 + Math.random() * 900, delay: Math.random() * 160, fill: 'both' }).finished
  })
  Promise.allSettled(vuelos).then(() => capa.remove())
}
