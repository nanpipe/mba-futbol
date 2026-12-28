import type { ReactNode } from 'react'

/** Tarjeta del partido con línea de corte: arriba qué es, abajo qué hacer. */
export function Tiquete({ arriba, children }: { arriba: ReactNode; children?: ReactNode }) {
  return (
    <div className="tiquete">
      <div style={{ padding: '22px 20px 18px' }}>{arriba}</div>
      {children && (
        <>
          <div className="tiquete-corte" aria-hidden><span /></div>
          <div style={{ padding: '14px 20px 20px' }}>{children}</div>
        </>
      )}
    </div>
  )
}
