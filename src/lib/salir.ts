import { createClient } from '@/lib/supabase/client'

/** Cierra la sesión y calla los avisos de este celular: puede ser prestado. */
export async function salir() {
  const callar = async () => {
    const reg = await navigator.serviceWorker?.getRegistration()
    const sub = await reg?.pushManager?.getSubscription()
    if (!sub) return
    await fetch('/api/push/subscribe', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => {})
    await sub.unsubscribe()
  }
  // Sin red o con un navegador raro, igual se sale.
  await Promise.race([callar().catch(() => {}), new Promise(r => setTimeout(r, 3000))])
  await createClient().auth.signOut()
  window.location.href = '/login'
}
