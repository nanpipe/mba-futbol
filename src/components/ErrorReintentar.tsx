'use client'

import { FormCenterLayout } from '@/components/FormCenterLayout'
import { ErrorAlert } from '@/components/ErrorAlert'
import { SIN_CONEXION } from '@/lib/miembroCliente'

/** Pantalla para cuando cargarMiembro lanza. Recargar repite toda la carga. */
export function ErrorReintentar() {
  return (
    <FormCenterLayout>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, textAlign: 'center' }}>
        <ErrorAlert message={SIN_CONEXION} />
        <button onClick={() => window.location.reload()} className="btn btn-primary">Reintentar</button>
      </div>
    </FormCenterLayout>
  )
}
