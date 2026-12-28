import type { NombreIcono } from '@/components/Icono'

// Team positions a player can pick (profile + teams). Single source of truth.
// Note: the FIFA card (mi-carta) uses a different, card-specific position list.
export const POSICIONES = ['portero', 'defensa', 'medio', 'delantero', 'cualquiera'] as const
export type Posicion = typeof POSICIONES[number]

export const POSICION_ICONO: Record<Posicion, NombreIcono> = {
  portero: 'guante',
  defensa: 'escudo',
  medio: 'balon',
  delantero: 'rayo',
  cualquiera: 'recargar',
}

export function isPosicion(v: unknown): v is Posicion {
  return typeof v === 'string' && (POSICIONES as readonly string[]).includes(v)
}
