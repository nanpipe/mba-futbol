import Link from 'next/link'
import { CuadroIcono } from '@/components/Icono'

/** Va encima del tiquete del partido, así que no compite con él: es una fila, no otro tiquete. */
export function EvaluationCTA({ partidoId, title, subtitle }: { partidoId: string; title: string; subtitle: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, background: 'var(--bg-card)' }}>
      <CuadroIcono n="medalla" />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 800, lineHeight: 1.2 }}>{title}</div>
        <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>{subtitle}</div>
      </div>
      <Link href={`/evaluar/${partidoId}`} className="btn btn-primary" style={{ padding: '0 18px' }}>Votar</Link>
    </div>
  )
}
