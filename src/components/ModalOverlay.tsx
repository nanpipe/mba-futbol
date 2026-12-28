'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icono } from '@/components/Icono'

/**
 * Fullscreen modal backdrop. Standard z-index 200; content centered.
 *
 * Se pinta en <body> con un portal, no donde se declara. Un modal declarado
 * dentro de una tarjeta queda atrapado en la capa de esa tarjeta (cualquier
 * ancestro con opacity animada, transform o filter crea una): su z-index solo
 * compite adentro, y la tarjeta siguiente se pinta encima. Así pasó con el
 * recorte de la foto del partido en el inicio: el contador del próximo partido
 * le quedaba encima y no se podía tocar.
 */
export function ModalOverlay({ children, onCerrar }: { children: React.ReactNode; onCerrar?: () => void }) {
  const [montado, setMontado] = useState(false)
  useEffect(() => { setMontado(true) }, [])
  if (!montado) return null
  return createPortal(
    <div className="modal-overlay" role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 200 }}>
      {children}
      {onCerrar && (
        <button onClick={onCerrar} aria-label="Cerrar" style={{ position: 'fixed', top: 'max(8px, env(safe-area-inset-top))', right: 12, width: 44, height: 44, border: 0, borderRadius: 22, background: 'var(--bg-elevated)', color: 'var(--text)', cursor: 'pointer', display: 'grid', placeItems: 'center' }}><Icono n="cerrar" size={22} /></button>
      )}
    </div>,
    document.body,
  )
}
