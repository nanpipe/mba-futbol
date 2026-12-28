'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Icono } from '@/components/Icono'

/**
 * El resultado de una acción: fijo encima del menú, donde se esté mirando.
 * Lo que salió bien se va solo; un error se queda hasta que lo cierran.
 */
export function Aviso({ texto, error, onCerrar, onDeshacer }: { texto: string; error: boolean; onCerrar: () => void; onDeshacer?: () => void }) {
  useEffect(() => {
    if (!texto || error) return
    const t = setTimeout(onCerrar, onDeshacer ? 8000 : 4000)
    return () => clearTimeout(t)
    // `onCerrar` cambia en cada pintada: con él aquí, el reloj no llegaría nunca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto, error])
  if (!texto) return null
  return createPortal(
    <div key={texto} role={error ? 'alert' : 'status'} className="sube" style={{
      position: 'fixed', zIndex: 300, left: 16, right: 16, maxWidth: 560, margin: '0 auto',
      bottom: 'calc(88px + env(safe-area-inset-bottom))',
      display: 'flex', alignItems: 'center', gap: 10, padding: '6px 6px 6px 16px', borderRadius: 14,
      fontSize: 15, fontWeight: 600, boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
      background: error ? 'var(--neg-bg)' : 'var(--pos-soft)', color: error ? 'var(--red)' : 'var(--pos)',
      border: `1px solid ${error ? 'var(--neg-line)' : 'var(--pos-line)'}`,
    }}>
      <Icono n={error ? 'alerta' : 'listo'} size={20} />
      <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{texto}</span>
      {onDeshacer && <button onClick={onDeshacer} style={{ minHeight: 44, padding: '0 12px', border: 0, background: 'none', color: 'inherit', font: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}>Deshacer</button>}
      <button onClick={onCerrar} aria-label="Cerrar" style={{ width: 44, height: 44, flexShrink: 0, border: 0, background: 'none', color: 'inherit', cursor: 'pointer' }}><Icono n="cerrar" /></button>
    </div>,
    document.body,
  )
}
