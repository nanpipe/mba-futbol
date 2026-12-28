import { useLayoutEffect, useRef, type RefObject } from 'react'

const REBOTE = 'cubic-bezier(.3, 1.45, .5, 1)'
export const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Todo lo que tenga `data-ficha="<id>"` dentro de la raíz viaja solo a su nuevo
 * lugar cuando React lo reacomoda, y entra rebotando la primera vez.
 *
 * Mide dónde estaba y dónde quedó, en vez de usar `transition`: una transición
 * de CSS se corta cuando React mueve el nodo, que es lo que pasa al cambiar a
 * dos jugadores de puesto o al ir de la cancha a la banca.
 *
 * Devuelve `barajar()`: la siguiente vez todas pasan por el centro.
 */
export function useDeslizar(raiz: RefObject<HTMLElement | null>) {
  const antes = useRef(new Map<string, { x: number; y: number }>())
  const baraja = useRef(false)

  useLayoutEffect(() => {
    const caja = raiz.current
    if (!caja) { antes.current.clear(); return }
    const base = caja.getBoundingClientRect()
    const barajando = baraja.current
    baraja.current = false
    const ahora = new Map<string, { x: number; y: number }>()

    const fichas = [...caja.querySelectorAll<HTMLElement>('[data-ficha]')].map(n => {
      const r = n.getBoundingClientRect(), m = new DOMMatrixReadOnly(getComputedStyle(n).transform)
      // Sin el desplazamiento de una animación que siga corriendo.
      const p = { x: r.left + r.width / 2 - base.left - m.m41, y: r.top + r.height / 2 - base.top - m.m42 }
      ahora.set(n.dataset.ficha!, p)
      return { n, p, m, a: antes.current.get(n.dataset.ficha!) }
    })
    antes.current = ahora
    if (sinMovimiento()) return

    const cancha = caja.querySelector('[data-cancha]')?.getBoundingClientRect()
    fichas.forEach(({ n, p, m, a }, i) => {
      if (a && !barajando && Math.hypot(a.x - p.x, a.y - p.y) < 1) return
      n.getAnimations().forEach(x => { if (x.id === 'ficha') x.cancel() })
      let pasos: Keyframe[], opciones: KeyframeAnimationOptions
      if (!a) {
        pasos = [{ opacity: 0, transform: 'translateY(36px) scale(.3)' }, { opacity: 1, transform: 'none' }]
        opciones = { duration: 520, delay: Math.min(i, 24) * 30, easing: REBOTE }
      } else {
        const de = `translate(${a.x - p.x + m.m41}px, ${a.y - p.y + m.m42}px)`
        if (barajando && cancha) {
          const cx = cancha.left - base.left + cancha.width / 2 - p.x, cy = cancha.top - base.top + cancha.height / 2 - p.y
          const centro = `translate(${cx}px, ${cy}px)`
          pasos = [
            { transform: de, easing: 'cubic-bezier(.5, 0, .8, .4)' },
            { transform: `${centro} scale(.85) rotate(${i % 2 ? 200 : -200}deg)`, offset: 0.42 },
            { transform: `${centro} scale(.85) rotate(${i % 2 ? 360 : -360}deg)`, offset: 0.55, easing: REBOTE },
            { transform: `rotate(${i % 2 ? 360 : -360}deg)` },
          ]
          opciones = { duration: 1050, delay: i * 35 }
        } else {
          pasos = [{ transform: de }, { transform: 'none' }]
          opciones = { duration: 560, delay: Math.min(i, 12) * 14, easing: REBOTE }
        }
      }
      n.animate(pasos, { ...opciones, id: 'ficha', fill: 'backwards' })
    })
  })

  return () => { baraja.current = true }
}
