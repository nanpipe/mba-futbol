import type { CSSProperties } from 'react'
import { COLORES_CAMISETA, esColorCamiseta } from '@/lib/camiseta'

/** Los iconos de la app: de línea y en el color del texto que los lleva. */
const TRAZOS = {
  alerta: 'M12 3l10 18H2zM12 10v4M12 17.5h.01',
  ajustes: 'M4 7h8M16 7h4M14 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M4 17h4M12 17h8M10 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  actividad: 'M3 12h4l3-7 4 14 3-7h4',
  avion: 'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z',
  baja: 'M22 17l-8.5-8.5-5 5L2 7M16 17h6v-6',
  balon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 8l4 3-1.5 4.5h-5L8 11zM12 8V2.5M16 11l5.5-1.5M14.5 15.5l3 4.5M9.5 15.5l-3 4.5M8 11L2.5 9.5',
  barras: 'M6 20v-6M12 20V4M18 20V10',
  boleto: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v10',
  borrar: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  buzon: 'M22 12h-6l-2 3h-4l-2-3H2M5 5h14l3 7v7H2v-7z',
  camara: 'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  camiseta: 'M8 4L3 7l2 5 2-1v9h10v-9l2 1 2-5-5-3a4 4 0 0 1-8 0z',
  campana: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  cancha: 'M4 5h16v14H4zM12 5v14M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
  casa: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  cerrar: 'M18 6 6 18M6 6l12 12',
  celular: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 18h.01',
  comprimir: 'M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3',
  copiar: 'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2zM4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2',
  correo: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 7l-10 6L2 7',
  editar: 'M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z',
  escudo: 'M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V5l8-3 8 3z',
  estrella: 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6-4.5-4.2 6.1-.8z',
  fondo: 'M4 8h16v12H4zM4 8l12-4v4M15.5 14h.01',
  fuego: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 1-3 0-6 2-10',
  guante: 'M7 13V6a1.5 1.5 0 0 1 3 0v5M10 10V4a1.5 1.5 0 0 1 3 0v6M13 10V5a1.5 1.5 0 0 1 3 0v6M16 11V8a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-6 6h-1c-2 0-3.5-1-4.5-2.5L4 13.5a1.5 1.5 0 0 1 2.5-1.5L7 13',
  instalar: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  listo: 'M20 6 9 17l-5-5',
  lugar: 'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  mas: 'M12 5v14M5 12h14',
  medalla: 'M12 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12M8.5 13L7 22l5-3 5 3-1.5-9',
  megafono: 'M3 11l15-5v13L3 14zM7 15.5V19a2 2 0 0 0 4 0v-2M21 10v5',
  modulos: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  mundo: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20',
  neutral: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8 15h8M9 9h.01M15 9h.01',
  paleta: 'M12 2a10 10 0 0 0 0 20c1.5 0 2-1 2-2 0-1.5-1-1.5-1-2.5s1-1.5 2-1.5h2a5 5 0 0 0 5-5c0-5-4.5-9-10-9M7.500 10.500h.01M12 7h.01M16.500 10.500h.01',
  pase: 'M4 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6 16C8 9 13 6 20 7M15 3l5 4-4 5',
  persona: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  personas: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  prohibido: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M5 5l14 14',
  pulgar: 'M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.760a2 2 0 0 0 1.790-1.110L12 2a3.130 3.130 0 0 1 3 3.880z',
  pulgarAbajo: 'M17 14V2M9 18.120 10 14H4.170a2 2 0 0 1-1.920-2.560l2.330-8A2 2 0 0 1 6.500 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.760a2 2 0 0 0-1.790 1.110L12 22a3.130 3.130 0 0 1-3-3.880z',
  rayo: 'M13 2L3 14h9l-1 8 10-12h-9z',
  recargar: 'M3 12a9 9 0 0 1 15-6.700L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.700L3 16M3 21v-5h5',
  recortar: 'M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2',
  reloj: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 6v6l4 2',
  repetir: 'M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3',
  trofeo: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4a4 4 0 0 0 4 4M16 6h4a4 4 0 0 1-4 4M12 14v6M8 20h8',
} as const

export type NombreIcono = keyof typeof TRAZOS

export function Icono({ n, size = 18, style }: { n: NombreIcono; size?: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden
      style={{ flexShrink: 0, verticalAlign: '-0.2em', ...style }}><path d={TRAZOS[n]} /></svg>
  )
}

/** El icono en su cuadro, para las filas que llevan a otra parte. */
export function CuadroIcono({ n }: { n: NombreIcono }) {
  return <span className="cuadro-icono"><Icono n={n} size={24} /></span>
}

/** La camiseta de un equipo: aquí el color sí es el dato. */
export function CamisetaEquipo({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinejoin="round" aria-hidden
      fill={esColorCamiseta(color) ? COLORES_CAMISETA[color] : 'none'} style={{ flexShrink: 0, verticalAlign: '-0.2em' }}><path d={TRAZOS.camiseta} /></svg>
  )
}
