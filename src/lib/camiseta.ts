const FEMENINO: Record<string, string> = { blanco: 'blanca', negro: 'negra', morado: 'morada' }

/** Qué camiseta llevar cuando no hay petos. Sin equipo confirmado, todas. */
export function queLlevar(color: string | null | undefined, minitorneo: boolean): string {
  if (color && FEMENINO[color]) return `Lleva camiseta ${FEMENINO[color]}.`
  return minitorneo
    ? 'Lleva camiseta blanca, negra y morada: aún no hay equipos.'
    : 'Lleva una camiseta blanca y una negra: aún no hay equipos.'
}
