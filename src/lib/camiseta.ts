/** Colores que un admin puede ponerle a un equipo. La base valida la misma lista. */
export const COLORES_CAMISETA = {
  blanco: '#ffffff', negro: '#0a0a0a', morado: '#8b5cf6', rojo: '#dc2626', azul: '#2563eb',
  amarillo: '#facc15', verde: '#16a34a', naranja: '#f97316', gris: '#9ca3af',
} as const

export type ColorCamiseta = keyof typeof COLORES_CAMISETA
export const esColorCamiseta = (v: unknown): v is ColorCamiseta => typeof v === 'string' && Object.hasOwn(COLORES_CAMISETA, v)

/** Un partido normal tiene dos equipos; un minitorneo, de 3 a 6. `partidos.colores` lleva uno por equipo. */
export const MIN_EQUIPOS_MINI = 3
export const MAX_EQUIPOS = 6
/** Como se llaman en la base: el color i es del equipo NOMBRES_EQUIPO[i]. */
export const NOMBRES_EQUIPO = ['A', 'B', 'C', 'D', 'E', 'F']
/** Los primeros `n` colores, para arrancar. */
export const coloresBase = (n: number) => Object.keys(COLORES_CAMISETA).slice(0, n)

/** Colores válidos y sin repetir para ese tipo de partido, o null. */
export function leerColores(v: unknown, minitorneo: boolean): ColorCamiseta[] | null {
  if (!Array.isArray(v) || !v.every(esColorCamiseta) || new Set(v).size !== v.length) return null
  return (minitorneo ? v.length >= MIN_EQUIPOS_MINI && v.length <= MAX_EQUIPOS : v.length === 2) ? v : null
}

const femenino = (color: string) => color.replace(/o$/, 'a')

/** Qué camiseta llevar cuando no hay petos. Sin equipo confirmado, una de cada una. */
export function queLlevar(color: string | null | undefined, colores: string[] = ['blanco', 'negro']): string {
  if (color) return `Lleva camiseta ${femenino(color)}.`
  // Nadie carga cuatro camisetas.
  if (colores.length > 3) return 'Aún no hay equipos: te avisamos de qué color ir.'
  const f = colores.map(femenino)
  return `Lleva camiseta ${f.slice(0, -1).join(', ')} y ${f[f.length - 1]}: aún no hay equipos.`
}
