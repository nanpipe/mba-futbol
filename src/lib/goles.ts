import { isUUID } from '@/lib/validation'

export interface GolesDe { player_id: string; goles: number }

/** Valida lo que anotó el admin. `null` si algo no cuadra. */
export function leerGoles(lista: unknown): GolesDe[] | null {
  if (!Array.isArray(lista) || lista.length > 60) return null
  const out: GolesDe[] = []
  for (const g of lista as Partial<GolesDe>[]) {
    if (!isUUID(g?.player_id) || !Number.isInteger(g.goles) || g.goles! < 0 || g.goles! > 99) return null
    if (out.some(o => o.player_id === g.player_id)) return null
    out.push({ player_id: g.player_id, goles: g.goles! })
  }
  return out.filter(g => g.goles > 0)
}
