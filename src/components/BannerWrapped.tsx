'use client'

import { MBAFC_CLUB_ID } from '@/lib/club'
import { useClub } from '@/hooks/useClub'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { fechaColombia } from '@/lib/promoHora'

/**
 * Entrada al MBA Wrapped desde el inicio. Solo en diciembre y enero, y solo si
 * el club lo abrió (o si eres admin, para revisarlo antes). En el resto del
 * año la página /wrapped sigue existiendo, pero no se anuncia.
 */
export function BannerWrapped() {
  const [anio, setAnio] = useState<number | null>(null)
  const [soloAdmins, setSoloAdmins] = useState(false)
  const club = useClub()

  useEffect(() => {
    const mes = Number(fechaColombia(new Date()).slice(5, 7))
    if (mes !== 12 && mes !== 1) return
    fetch('/api/wrapped?estado=1')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d?.visible) return
        // En enero se muestra el del año que acaba de terminar.
        setAnio(mes === 1 ? d.anio - 1 : d.anio)
        setSoloAdmins(!d.publico)
      })
      .catch(() => { /* sin banner: no es algo que deba molestar */ })
  }, [])

  if (!anio) return null
  return (
    <Link href="/wrapped" style={{
      display: 'flex', alignItems: 'center', gap: 14, padding: '16px 18px', marginBottom: 20,
      borderRadius: 14, textDecoration: 'none', color: '#fff',
      background: 'linear-gradient(120deg, #14532d, #4c1d95 60%, #be185d)',
    }}>
      <span style={{ fontSize: 34 }}>🎁</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="display" style={{ display: 'block', fontSize: 26, letterSpacing: '0.04em', lineHeight: 1 }}>Tu {club.id === MBAFC_CLUB_ID ? 'MBA ' : ''}Wrapped {anio}</span>
        <span style={{ display: 'block', fontSize: 14, opacity: 0.9, marginTop: 4 }}>
          {soloAdmins ? 'Vista previa: solo la ven los admins' : 'Tu año en la cancha. Todo vale.'}
        </span>
      </span>
      <span style={{ fontSize: 22 }}>→</span>
    </Link>
  )
}
