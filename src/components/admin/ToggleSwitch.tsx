'use client'

interface Props {
  checked: boolean
  onChange: (value: boolean) => void
  /** Qué prende y apaga: lo lee un lector de pantalla. */
  label: string
}

export function ToggleSwitch({ checked, onChange, label }: Props) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label}
      onClick={() => onChange(!checked)}
      // El dibujo mide 24 de alto; lo que se toca, 44.
      style={{ flexShrink: 0, width: 44, height: 44, padding: 0, border: 'none', background: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
    >
      <span style={{ position: 'relative', width: 44, height: 24, borderRadius: 12, background: checked ? 'var(--primary)' : 'var(--border-light)', transition: 'background 0.2s' }}>
        <span style={{ position: 'absolute', top: 3, left: checked ? 23 : 3, width: 18, height: 18, borderRadius: '50%', background: checked ? 'var(--on-primary)' : 'var(--text)', transition: 'left 0.2s' }} />
      </span>
    </button>
  )
}
