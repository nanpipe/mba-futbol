import { useEffect, useRef, useState, type RefObject } from 'react'

/** Lo que hay que mover para que deje de ser un toque. */
const UMBRAL = 6
/** Va un poco arriba del dedo, para que se vea. */
const ALZA = 36

/**
 * Arrastrar con el dedo o con el mouse, sin librería (el arrastre de HTML no
 * existe en el celular).
 *
 * - `data-arrastra="<id>"`: lo que se puede arrastrar.
 * - `data-agarre`: de dónde se agarra con el dedo. Lleva `touch-action: none`,
 *   así que ahí no se desliza la página: que sea chico. Con mouse sirve todo.
 * - `data-suelta="<destino>"`: dónde se puede soltar.
 */
export function useArrastre(raiz: RefObject<HTMLElement | null>, alSoltar: (id: string, destino: string) => void, alEmpezar: () => void) {
  const [arrastrando, setArrastrando] = useState<string | null>(null)
  const [sobre, setSobre] = useState<string | null>(null)
  const acciones = useRef({ alSoltar, alEmpezar })
  useEffect(() => { acciones.current = { alSoltar, alEmpezar } })

  useEffect(() => {
    const caja = raiz.current
    if (!caja) return
    let gesto: { id: string; el: HTMLElement; puntero: number; x: number; y: number; copia: HTMLElement | null } | null = null

    const destino = (e: PointerEvent, id: string) => {
      const d = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-suelta]')?.dataset.suelta
      return d && d !== id ? d : null
    }
    const terminar = () => {
      gesto?.copia?.remove()
      if (gesto) gesto.el.style.opacity = ''
      gesto = null
      setArrastrando(null); setSobre(null)
      window.removeEventListener('pointermove', mueve)
      window.removeEventListener('pointerup', suelta)
      window.removeEventListener('pointercancel', terminar)
      window.removeEventListener('keydown', tecla)
    }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') terminar() }
    const mueve = (e: PointerEvent) => {
      if (!gesto || e.pointerId !== gesto.puntero) return
      const dx = e.clientX - gesto.x, dy = e.clientY - gesto.y
      if (!gesto.copia) {
        if (Math.hypot(dx, dy) < UMBRAL) return
        // Solo el círculo: la tarjeta entera taparía el equipo donde se suelta.
        const pieza = gesto.el.querySelector<HTMLElement>('[data-agarre]') ?? gesto.el
        const r = pieza.getBoundingClientRect()
        const copia = pieza.cloneNode(true) as HTMLElement
        // Va en <body>: dentro de la raíz, useDeslizar la tomaría por otra ficha.
        copia.className += ' en-la-mano'
        Object.assign(copia.style, { left: `${gesto.x - r.width / 2}px`, top: `${gesto.y - r.height / 2 - ALZA}px`, width: `${r.width}px` })
        document.body.append(copia)
        gesto.copia = copia
        gesto.el.style.opacity = '0.3'
        acciones.current.alEmpezar()
        setArrastrando(gesto.id)
      }
      e.preventDefault()
      gesto.copia.style.transform = `translate(${dx}px, ${dy}px) scale(1.2)`
      setSobre(destino(e, gesto.id))
    }
    const suelta = (e: PointerEvent) => {
      if (!gesto || e.pointerId !== gesto.puntero) return
      const { id, copia } = gesto
      const d = copia ? destino(e, id) : null
      if (copia) {
        // El clic que el navegador manda al soltar no es un toque.
        const tragar = (c: Event) => { c.stopPropagation(); c.preventDefault() }
        window.addEventListener('click', tragar, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', tragar, true), 50)
      }
      terminar()
      if (d) acciones.current.alSoltar(id, d)
    }
    const baja = (e: PointerEvent) => {
      if (gesto || e.button !== 0) return
      const t = e.target as Element
      const el = t.closest<HTMLElement>('[data-arrastra]')
      if (!el || (e.pointerType !== 'mouse' && !t.closest('[data-agarre]'))) return
      gesto = { id: el.dataset.arrastra!, el, puntero: e.pointerId, x: e.clientX, y: e.clientY, copia: null }
      window.addEventListener('pointermove', mueve)
      window.addEventListener('pointerup', suelta)
      window.addEventListener('pointercancel', terminar)
      window.addEventListener('keydown', tecla)
    }
    // El navegador trae su propio arrastre para las fotos.
    const nativo = (e: Event) => e.preventDefault()
    caja.addEventListener('pointerdown', baja)
    caja.addEventListener('dragstart', nativo)
    return () => { caja.removeEventListener('pointerdown', baja); caja.removeEventListener('dragstart', nativo); terminar() }
  }, [raiz])

  return { arrastrando, sobre }
}
