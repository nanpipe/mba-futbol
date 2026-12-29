'use client'

import { CamisetaEquipo } from '@/components/Icono'
import { nombreColor } from '@/lib/planAlineacion'

interface ConMarcador { tipo?: string; colores: string[]; goles_a?: number | null; goles_b?: number | null; puntos?: number[] | null }

/** Lo guardado, un texto por equipo; vacío es "todavía no se sabe", que no es cero. */
export function marcadorDe(p: ConMarcador): string[] {
  const v = p.tipo === 'minitorneo' ? p.puntos : [p.goles_a, p.goles_b]
  return p.colores.map((_, i) => (v?.[i] == null ? '' : String(v[i])))
}
export const marcadorCompleto = (valores: string[]) => valores.length > 1 && valores.every(v => /^\d+$/.test(v.trim()))
/** Lo que espera la API: goles en un partido normal, puntos por equipo en un minitorneo. */
export const cuerpoMarcador = (tipo: string | undefined, valores: string[]): Record<string, number | number[]> => tipo === 'minitorneo'
  ? { puntos: valores.map(Number) } : { goles_a: Number(valores[0]), goles_b: Number(valores[1]) }

/** Una casilla por equipo, con su camiseta. Sirve para dos equipos o para seis. */
export function CamposMarcador({ colores, valores, onChange }: { colores: string[]; valores: string[]; onChange: (v: string[]) => void }) {
  return (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      {colores.map((c, i) => (
        <label key={c} style={{ display: 'block', fontSize: 14, color: 'var(--text-muted)' }}>
          <span style={{ display: 'block', marginBottom: 4 }}><CamisetaEquipo color={c} /> {nombreColor(c)}</span>
          <input type="number" inputMode="numeric" min="0" max="999" value={valores[i] ?? ''}
            onChange={e => onChange(colores.map((_, k) => (k === i ? e.target.value : valores[k] ?? '')))}
            style={{ width: 84, padding: '8px 10px', textAlign: 'center', fontSize: 22, fontWeight: 700 }} />
        </label>
      ))}
    </div>
  )
}
