'use client'

import { useEffect } from 'react'
import { FormCenterLayout } from '@/components/FormCenterLayout'
import { HOST_VIEJO } from '@/lib/slugs'

// Deja el dispositivo sin nada de la dirección vieja: avisos, caché y service worker.
async function limpiar() {
  const registros = await navigator.serviceWorker?.getRegistrations().catch(() => []) ?? []
  await Promise.allSettled(registros.map(async r => {
    try {
      await (await r.pushManager?.getSubscription())?.unsubscribe()
    } finally {
      await r.unregister()
    }
  }))
  const claves = await window.caches?.keys() ?? []
  await Promise.allSettled(claves.map(k => caches.delete(k)))
}

export default function MudanzaPage() {
  useEffect(() => {
    // Solo en la vieja: en localhost o un preview borraría lo de quien está probando.
    if (location.hostname === HOST_VIEJO) limpiar().catch(() => {})
  }, [])

  // A propósito no dice cuál es la dirección nueva: el club la comparte aparte.
  return (
    <FormCenterLayout>
      <div style={{ padding: '32px 0', textAlign: 'center' }}>
        <h1 className="display" style={{ fontSize: 36, letterSpacing: '0.05em', lineHeight: 1.1, margin: 0 }}>
          Esta app ya no funciona
        </h1>
        <p style={{ margin: '16px 0 0', lineHeight: 1.5 }}>
          Elimínala de tu celular.
        </p>
      </div>
    </FormCenterLayout>
  )
}
