'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useClub } from '@/hooks/useClub'
import { moduloActivo } from '@/lib/modulos'

const SECCIONES = [
  { href: '/',          texto: 'Partido',  icono: 'M4 5h16v14H4zM12 5v14M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5' },
  { href: '/puntaje',   texto: 'Puntaje',  icono: 'M5 20v-7M12 20V4M19 20v-11' },
  { href: '/historial', texto: 'Historia', icono: 'M12 7v5l3 2M4 12a8 8 0 1 0 3-6.2M4 4v4h4' },
  { href: '/perfil',    texto: 'Yo',       icono: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20a7.5 7.5 0 0 1 15 0' },
]

/** Menú fijo de abajo. Solo en las cuatro secciones: el panel, la votación y el
 *  registro son tareas con su propia salida. */
export function MenuInferior() {
  const ruta = usePathname()
  if (!SECCIONES.some(s => s.href === ruta)) return null
  return <Menu ruta={ruta} />
}

function Menu({ ruta }: { ruta: string }) {
  const club = useClub()
  const visibles = SECCIONES.filter(s => s.href !== '/puntaje' || moduloActivo(club.settings, 'usar_rating'))
  return (
    <>
      <div className="menu-inferior-hueco" aria-hidden />
      <nav className="menu-inferior" aria-label="Secciones">
        {visibles.map(s => (
          <Link key={s.href} href={s.href} aria-current={s.href === ruta ? 'page' : undefined}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={s.icono} /></svg>
            {s.texto}
          </Link>
        ))}
      </nav>
    </>
  )
}
