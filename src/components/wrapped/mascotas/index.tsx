// Mascotas animadas del MBA Wrapped: SVG + CSS propios, sin Lottie ni
// librerías (cero dependencias, cero licencias, livianas en el celular).
// Cada una trae su <style> con clases y keyframes prefijados, y se apaga con
// "reducir movimiento".
import { Perro } from './Perro'
import { Pedo } from './Pedo'
import { Cerveza } from './Cerveza'
import { Fantasma } from './Fantasma'
import { Trofeo } from './Trofeo'
import { Balon } from './Balon'
import { Llorando } from './Llorando'
import { Fuego } from './Fuego'
import { Cohete } from './Cohete'
import { Cronometro } from './Cronometro'
import { Corazon } from './Corazon'
import { PulgarAbajo } from './PulgarAbajo'
import { Musculo } from './Musculo'
import { Trebol } from './Trebol'
import { GatoNegro } from './GatoNegro'
import { Megafono } from './Megafono'
import { Colador } from './Colador'
import { Guante } from './Guante'
import { Escudo } from './Escudo'
import { Diana } from './Diana'

export const MASCOTAS = {
  perro: Perro, pedo: Pedo, cerveza: Cerveza, fantasma: Fantasma,
  trofeo: Trofeo, balon: Balon, llorando: Llorando, fuego: Fuego, cohete: Cohete,
  cronometro: Cronometro, corazon: Corazon, pulgarAbajo: PulgarAbajo, musculo: Musculo,
  trebol: Trebol, gatoNegro: GatoNegro, megafono: Megafono, colador: Colador,
  guante: Guante, escudo: Escudo, diana: Diana,
} as const

export type MascotaId = keyof typeof MASCOTAS

export function Mascota({ id, size }: { id: MascotaId; size?: number }) {
  const M = MASCOTAS[id]
  return <M size={size} />
}
