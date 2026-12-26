import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { clubExplicito, getClubId } from '@/lib/club'

export type Miembro = {
  id: string; user_id: string; club_id: string; username: string; email: string
  role: 'player' | 'admin' | 'superadmin'; aprobado: boolean; baneado: boolean
}

/** Aprobado, o con un rol que ya implica estar adentro. */
export function tieneAcceso(p: { aprobado: boolean; role: string }): boolean {
  return p.aprobado || p.role === 'admin' || p.role === 'superadmin'
}

const no = (status: number, error: string, codigo?: 'elegir' | 'pendiente' | 'sin_club') =>
  ({ ok: false as const, res: NextResponse.json({ error, codigo }, { status }) })

/**
 * La persona de la sesión EN el club activo. No rechaza baneados: cada ruta
 * conserva la regla que ya tenía.
 */
export async function miembroActual(
  req: NextRequest, opts?: { rol?: 'admin' | 'superadmin' }
): Promise<{ ok: true; yo: Miembro } | { ok: false; res: NextResponse }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return no(401, 'No autenticado')

  const { data, error } = await createAdminClient()
    .from('profiles')
    .select('id, user_id, club_id, username, email, role, aprobado, baneado')
    .eq('user_id', user.id)
  if (error) {
    console.error('[miembro] profiles:', error.message)
    return no(500, 'Error interno. Intenta de nuevo.')
  }
  const perfiles = (data ?? []) as Miembro[]

  let yo: Miembro | undefined
  if (clubExplicito(req)) {
    yo = perfiles.find(p => p.club_id === getClubId(req))
    if (!yo) return no(403, 'No perteneces a este club', 'sin_club')
    if (!tieneAcceso(yo)) return no(403, 'Tu solicitud está pendiente de aprobación', 'pendiente')
  } else {
    const activos = perfiles.filter(tieneAcceso)
    if (activos.length > 1) return no(403, 'Elige un club', 'elegir')
    yo = activos[0]
    if (!yo) {
      return perfiles.length
        ? no(403, 'Tu solicitud está pendiente de aprobación', 'pendiente')
        : no(403, 'No perteneces a ningún club', 'sin_club')
    }
  }

  if (opts?.rol && yo.role !== 'superadmin' && yo.role !== opts.rol) return no(403, 'Sin permisos')

  return { ok: true, yo }
}
