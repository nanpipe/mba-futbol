'use client'

import { useEffect, useState } from 'react'
import { sinMovimiento } from '@/hooks/useDeslizar'

/** Un número que sube contando hasta su valor. */
export function Numero({ valor, desde = 0, formato = n => String(Math.round(n)) }: { valor: number; desde?: number; formato?: (n: number) => string }) {
  const [n, setN] = useState(desde)
  useEffect(() => {
    if (sinMovimiento()) { setN(valor); return }
    let cuadro = 0
    const inicio = performance.now()
    const paso = (t: number) => {
      const k = Math.min(1, Math.max(0, t - inicio) / 900)
      setN(k === 1 ? valor : desde + (valor - desde) * (1 - (1 - k) ** 4))
      if (k < 1) cuadro = requestAnimationFrame(paso)
    }
    cuadro = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(cuadro)
  }, [valor, desde])
  // Un lector de pantalla oye el número final, no el conteo.
  return <><span aria-hidden>{formato(n)}</span><span className="solo-lector">{formato(valor)}</span></>
}
