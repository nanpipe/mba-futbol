import { NextRequest } from 'next/server'

export const MBAFC_CLUB_ID = 'a0000000-0000-0000-0000-000000000001'

/** Qué club se quiere ver. Nunca da permiso: eso lo decide el perfil. */
export const CLUB_COOKIE = 'club'

export function opcionesCookieClub(req: NextRequest) {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: req.nextUrl.protocol === 'https:',
    maxAge: 60 * 60 * 24 * 365,
  }
}

/**
 * Read club_id injected by middleware.
 * Falls back to MBA FC in dev/missing-header scenarios.
 * Use in API route handlers: getClubId(req)
 */
export function getClubId(req: NextRequest): string {
  return req.headers.get('x-club-id') ?? MBAFC_CLUB_ID
}

/** true solo si el club salió de la cookie, no del club por defecto. */
export function clubExplicito(req: NextRequest): boolean {
  return req.headers.get('x-club-explicito') === '1'
}

/** El nombre viaja codificado: un encabezado no admite emojis. */
export function decodificarNombre(valor: string | null): string | null {
  if (!valor) return null
  try { return decodeURIComponent(valor) } catch { return valor }
}

export function getClubNombre(req: NextRequest): string {
  return decodificarNombre(req.headers.get('x-club-nombre')) ?? 'MBA FC'
}
