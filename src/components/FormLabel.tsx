'use client'

interface Props {
  label: string
  required?: boolean
}

export function FormLabel({ label, required = false }: Props) {
  return (
    <label className="mono" style={{
      fontSize: 13,
      color: 'var(--text-muted)',

      display: 'block',
      marginBottom: 8,
      
    }}>
      {label}{required && <span style={{ color: 'var(--red)' }}> *</span>}
    </label>
  )
}
