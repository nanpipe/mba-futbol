'use client'

interface Props {
  title: string
  icon?: string
  count?: number | null
  color?: string
}

export function SectionHeader({ title, icon = '', count }: Props) {
  return (
    <h2 className="subtitulo" style={{ marginBottom: 12 }}>
      {icon} {title}{count !== null && count !== undefined && ` (${count})`}
    </h2>
  )
}
