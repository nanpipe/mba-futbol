'use client'

/** Selector de vistas. Cada opción es [valor, texto]. */
export function Segmentado<T extends string>({ opciones, valor, onChange, label }: {
  opciones: readonly (readonly [T, React.ReactNode])[]
  valor: T
  onChange: (v: T) => void
  label: string
}) {
  const lugar = Math.max(0, opciones.findIndex(([v]) => v === valor))
  return (
    <div className="segmentado" role="group" aria-label={label}>
      <span aria-hidden className="segmentado-pastilla" style={{ width: `calc((100% - 8px) / ${opciones.length})`, transform: `translateX(${lugar * 100}%)` }} />
      {opciones.map(([v, texto]) => (
        <button key={v} type="button" aria-pressed={v === valor} onClick={() => onChange(v)}>{texto}</button>
      ))}
    </div>
  )
}
