import webpush from 'web-push'
import { createAdminClient } from '@/lib/supabase/admin'

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || 'mailto:admin@futbol.niebla.co',
  process.env.NEXT_PUBLIC_PUSHER_APP_KEY!,
  process.env.PUSHER_APP_SECRET!
)

const SLUG_TTL = 5 * 60 * 1000
const slugs = new Map<string, { slug: string; hasta: number }>()

export async function slugDeClub(clubId: string): Promise<string | null> {
  const enCache = slugs.get(clubId)
  if (enCache && enCache.hasta > Date.now()) return enCache.slug
  try {
    const { data } = await createAdminClient().from('clubs').select('slug').eq('id', clubId).single()
    const slug = (data as { slug?: string } | null)?.slug
    if (!slug) return null
    slugs.set(clubId, { slug, hasta: Date.now() + SLUG_TTL })
    return slug
  } catch {
    // Sin slug el aviso sale igual, con la url sin prefijo.
    return null
  }
}

export async function sendPush(
  subscription: { endpoint: string; p256dh: string; auth: string; club_id: string },
  payload: { title: string; body: string; url?: string }
) {
  // `/<slug>` hace que al tocar el aviso se abra el club que lo mandó.
  let { url } = payload
  if (url?.startsWith('/') && !url.startsWith('//')) {
    const slug = await slugDeClub(subscription.club_id)
    if (slug) url = `/${slug}${url === '/' ? '' : url}`
  }
  await webpush.sendNotification(
    { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
    JSON.stringify({ ...payload, url })
  )
}

// Push-service status codes that mean the subscription is permanently dead and
// should be pruned: 400 (bad/VAPID mismatch), 403 (VAPID rejected), 404 (gone),
// 410 (gone). Retrying these never succeeds.
const DEAD_PUSH_CODES = new Set([400, 403, 404, 410])

export function isDeadPushError(err: unknown): boolean {
  const code = (err as { statusCode?: number })?.statusCode
  return code !== undefined && DEAD_PUSH_CODES.has(code)
}
