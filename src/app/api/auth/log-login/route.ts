import { NextRequest, NextResponse } from 'next/server'
import { miembroActual } from '@/lib/miembro'
import { logActivity } from '@/lib/activityLog'
import { getClientIp } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const m = await miembroActual(req)
  // Sin perfil aprobado en el club activo no hay ingreso que anotar.
  if (!m.ok) return m.res.status === 403 ? NextResponse.json({ ok: true }) : m.res
  const { yo } = m

  // IP que pone el proxy, no la que dice el cliente.
  const clientIp = getClientIp(req)
  const ip = clientIp === 'unknown' ? null : clientIp

  await logActivity({
    user_id: yo.id,
    username: yo.username,
    club_id: yo.club_id,
    accion: 'login',
    detalles: { role: yo.role },
    ip,
  })

  return NextResponse.json({ ok: true })
}
