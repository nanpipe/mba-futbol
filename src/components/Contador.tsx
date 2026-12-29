'use client'

/** −/+ para contar sin teclado: esto se usa en el celular. */
export function Contador({ valor, set, min = 0, max, label, de = '' }: {
  valor: number; set: (n: number) => void; min?: number; max: number; label: React.ReactNode
  /** Para el lector de pantalla cuando hay varios contadores juntos: "a pipes22". */
  de?: string
}) {
  const btn: React.CSSProperties = {
    width: 44, height: 44, borderRadius: 10, cursor: 'pointer', fontSize: 18,
    border: '1px solid var(--border-light)', background: 'var(--bg-card)', color: 'var(--text)',
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', flex: 1, minWidth: 0 }}>{label}</span>
      <button type="button" style={btn} disabled={valor <= min} onClick={() => set(Math.max(min, valor - 1))} aria-label={`menos ${de}`.trim()}>−</button>
      <span key={valor} className="display salta" style={{ fontSize: 18, width: 26, textAlign: 'center' }}>{valor}</span>
      <button type="button" style={btn} disabled={valor >= max} onClick={() => set(Math.min(max, valor + 1))} aria-label={`más ${de}`.trim()}>+</button>
    </div>
  )
}
