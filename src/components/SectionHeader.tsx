'use client'

import { Icono, type NombreIcono } from '@/components/Icono'

interface Props {
  title: string
  icon?: NombreIcono
  count?: number | null
}

export function SectionHeader({ title, icon, count }: Props) {
  return (
    <h2 className="subtitulo" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
      {icon && <Icono n={icon} size={22} style={{ color: 'var(--primary)' }} />}
      <span>{title}{count !== null && count !== undefined && ` (${count})`}</span>
    </h2>
  )
}
