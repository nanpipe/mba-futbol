import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logActivity } from '@/lib/activityLog'
import { getClientIp } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const admin = createAdminClient()

  const { data: profile } = await admin
    .from('profiles')
    .select('username, role')
    .eq('id', user.id)
    .single()

  // IP que pone el proxy, no la que dice el cliente.
  const clientIp = getClientIp(req)
  const ip = clientIp === 'unknown' ? null : clientIp

  const role = (profile as { role?: string })?.role ?? 'player'
  const username = (profile as { username?: string })?.username ?? user.email ?? 'unknown'

  await logActivity({
    user_id: user.id,
    username,
    accion: 'login',
    detalles: { role },
    ip,
  })

  return NextResponse.json({ ok: true })
}
