'use client'

import { useEffect } from 'react'
import { HOST_VIEJO } from '@/lib/slugs'

export function ServiceWorkerRegistration() {
  useEffect(() => {
    // En la dirección vieja /mudanza lo está quitando: no volver a ponerlo.
    if ('serviceWorker' in navigator && location.hostname !== HOST_VIEJO) {
      navigator.serviceWorker.register('/sw.js').catch(console.error)
    }
  }, [])
  return null
}
