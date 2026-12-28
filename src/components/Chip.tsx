/** Un filtro o una opción de varias: relleno de marca cuando está elegido. */
export function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={activo} className={`btn opcion ${activo ? 'btn-primary' : 'btn-ghost'}`} style={{ padding: '0 16px', gap: 6 }}>
      {children}
    </button>
  )
}
