import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendUsernameEmail } from '@/lib/email'
import { isEmail } from '@/lib/validation'
import { logActivity } from '@/lib/activityLog'
import { clubExplicito, getClubId, getClubNombre } from '@/lib/club'
import { isRateLimited, getClientIp } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const ip = getClientIp(req)
  if (isRateLimited(`recuperar-usuario:${ip}`, 5, 15 * 60 * 1000)) {
    return NextResponse.json({ error: 'Demasiados intentos. Intenta más tarde.' }, { status: 429 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 })
  }

  const { email } = body
  if (!isEmail(email)) return NextResponse.json({ error: 'Email inválido' }, { status: 400 })

  // La misma respuesta de siempre: no se dice si ese correo existe.
  if (isRateLimited(`correo-acceso:${(email as string).trim().toLowerCase()}`, 5, 60 * 60 * 1000)) return NextResponse.json({ ok: true })

  const admin = createAdminClient()
  const { data } = await admin
    .from('profiles')
    .select('username, club_id, clubs(nombre)')
    .eq('email', (email as string).trim().toLowerCase())
  const perfiles = (data ?? []) as unknown as
    { username: string; club_id: string; clubs: { nombre: string } | null }[]

  // Always return ok to avoid email enumeration
  if (!perfiles.length) return NextResponse.json({ ok: true })

  // Con el enlace de un club, ese; si no, uno por cada club (con tope).
  const delClub = clubExplicito(req) ? perfiles.filter(p => p.club_id === getClubId(req)) : []
  for (const p of (delClub.length ? delClub : perfiles).slice(0, 5)) {
    await sendUsernameEmail({
      email: (email as string).trim().toLowerCase(),
      username: p.username,
      clubNombre: p.clubs?.nombre ?? getClubNombre(req),
    })
  }

  await logActivity({ accion: 'recuperar_usuario', detalles: { email: (email as string).trim().toLowerCase() }, ip: getClientIp(req) })

  return NextResponse.json({ ok: true })
}
