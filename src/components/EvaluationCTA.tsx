'use client'

import Link from 'next/link'

export function EvaluationCTA({ partidoId, title, subtitle }: { partidoId: string; title: string; subtitle: string }) {
  return (
    <div className="tiquete" style={{ padding: 20 }}>
      <div style={{ fontSize: 24, lineHeight: 1.1, fontWeight: 800, fontStretch: '115%' }}>{title}</div>
      <div style={{ margin: '8px 0 16px', fontWeight: 500 }}>{subtitle}</div>
      <Link href={`/evaluar/${partidoId}`} className="btn btn-primary" style={{ width: '100%' }}>Votar</Link>
    </div>
  )
}
