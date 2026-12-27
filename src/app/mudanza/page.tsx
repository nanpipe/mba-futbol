'use client'

import { useEffect, useState } from 'react'
import { FormCenterLayout } from '@/components/FormCenterLayout'
import { HOST_VIEJO } from '@/lib/slugs'

const DESTINO = 'https://futbolmba.com/mba'

const PASOS = [
  'Borra esta app de tu celular.',
  'Abre futbolmba.com/mba en Safari (iPhone) o en Chrome (Android).',
  'Agrégala a la pantalla de inicio.',
  'Entra con el mismo usuario y contraseña.',
  'Activa las notificaciones.',
]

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
  const [copiado, setCopiado] = useState<'no' | 'si' | 'fallo'>('no')

  useEffect(() => {
    // Solo en la vieja: en localhost o un preview borraría lo de quien está probando.
    if (location.hostname === HOST_VIEJO) limpiar().catch(() => {})
  }, [])

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(DESTINO)
      setCopiado('si')
    } catch {
      setCopiado('fallo')
    }
  }

  return (
    <FormCenterLayout>
      <div style={{ padding: '32px 0' }}>
        <h1 className="display" style={{ fontSize: 36, letterSpacing: '0.05em', lineHeight: 1.1, textAlign: 'center', margin: 0 }}>
          Nos mudamos a <span style={{ color: 'var(--primary)', whiteSpace: 'nowrap' }}>futbolmba.com</span>
        </h1>
        <p style={{ textAlign: 'center', color: 'var(--text-dim)', margin: '16px 0 24px' }}>
          Tu cuenta, tu puntaje y tu historia siguen igual.
        </p>

        <ol style={{ paddingLeft: 24, margin: '0 0 24px', display: 'flex', flexDirection: 'column', gap: 12, lineHeight: 1.4 }}>
          {PASOS.map(p => <li key={p}>{p}</li>)}
        </ol>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <a href={DESTINO} target="_blank" rel="noopener noreferrer" className="btn btn-primary" style={{ textDecoration: 'none' }}>
            Abrir futbolmba.com
          </a>
          <button type="button" onClick={copiar} className="btn btn-ghost">
            {copiado === 'si' ? 'Enlace copiado' : 'Copiar enlace'}
          </button>
        </div>

        <p role="status" className="mono" style={{ fontSize: 12, textAlign: 'center', color: 'var(--text-muted)', marginTop: 16, userSelect: 'text' }}>
          {copiado === 'fallo'
            ? `No se pudo copiar. Escríbelo así: ${DESTINO}`
            : 'Copia el enlace antes de borrar la app.'}
        </p>
      </div>
    </FormCenterLayout>
  )
}
