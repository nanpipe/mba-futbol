import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { miembroActual } from '@/lib/miembro'
import { isRateLimited } from '@/lib/rateLimit'
import { notifyAdmins } from '@/lib/notifyAdmins'

// Hosts of the push services browsers actually hand out (Chrome/Android,
// Firefox, Safari/iOS, Edge/Windows). Anything else is refused.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)push\.apple\.com$/,
  /(^|\.)notify\.windows\.com$/,
]

function esEndpointPushValido(raw: string): boolean {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' && u.port === '' && !u.username && !u.password && PUSH_HOSTS.some(r => r.test(u.hostname))
  } catch {
    return false
  }
}

export async function POST(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  // Por persona y no por IP: varios celulares comparten la del operador.
  if (isRateLimited(`push-subscribe:${yo.id}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Demasiados intentos. Intenta más tarde.' }, { status: 429 })
  }
  const admin = createAdminClient()

  let sub: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
  try { sub = await req.json() } catch { return NextResponse.json({ error: 'JSON inválido' }, { status: 400 }) }
  const { endpoint } = sub ?? {}
  const p256dh = sub?.keys?.p256dh
  const auth = sub?.keys?.auth
  if (
    typeof endpoint !== 'string' || endpoint.length > 2048 ||
    typeof p256dh !== 'string' || p256dh.length > 256 ||
    typeof auth !== 'string' || auth.length > 256
  ) {
    return NextResponse.json({ error: 'Suscripción inválida' }, { status: 400 })
  }
  // The server later POSTs to this URL (web-push). Accepting any URL let a
  // logged-in user point our server at arbitrary hosts — internal ones included.
  if (!esEndpointPushValido(endpoint)) {
    return NextResponse.json({ error: 'Suscripción inválida' }, { status: 400 })
  }

  // La app vuelve a registrar el mismo celular cada semana: solo avisa la primera vez.
  const { data: yaEstaba, error: errBuscar } = await admin
    .from('push_subscriptions').select('id').eq('player_id', yo.id).eq('endpoint', endpoint).maybeSingle()

  const { error } = await admin
    .from('push_subscriptions')
    .upsert(
      { club_id: yo.club_id, player_id: yo.id, endpoint, p256dh, auth },
      { onConflict: 'player_id,endpoint' }
    )

  if (error) {
    console.error('[push/subscribe] upsert failed:', error.message)
    return NextResponse.json({ error: 'No se pudo guardar la suscripción' }, { status: 500 })
  }
  if (!yaEstaba && !errBuscar) {
    await notifyAdmins(admin, yo.club_id, 'avisos_activados', '🔔 Notificaciones activadas', `@${yo.username} activó las notificaciones.`)
  }
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()

  let parsed: Record<string, unknown>
  try { parsed = await req.json() } catch { return NextResponse.json({ error: 'JSON inválido' }, { status: 400 }) }

  const { endpoint } = parsed
  if (typeof endpoint !== 'string' || endpoint.length < 1 || endpoint.length > 2048) {
    return NextResponse.json({ error: 'endpoint inválido' }, { status: 400 })
  }

  // Este celular, en todos los clubes de la persona.
  const { data: perfiles } = await admin.from('profiles').select('id').eq('user_id', yo.user_id)
  await admin
    .from('push_subscriptions')
    .delete()
    .in('player_id', (perfiles ?? []).map(p => p.id as string))
    .eq('endpoint', endpoint)

  return NextResponse.json({ ok: true })
}
