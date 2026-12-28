'use client'

/** Selector de vistas. Cada opción es [valor, texto]. */
export function Segmentado<T extends string>({ opciones, valor, onChange, label }: {
  opciones: readonly (readonly [T, string])[]
  valor: T
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div className="segmentado" role="group" aria-label={label}>
      {opciones.map(([v, texto]) => (
        <button key={v} type="button" aria-pressed={v === valor} onClick={() => onChange(v)}>{texto}</button>
      ))}
    </div>
  )
}
