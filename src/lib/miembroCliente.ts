export type EstadoClub = { slug: string; nombre: string; estado: 'ok' | 'pendiente' | 'baneado' }

export type RespuestaMiembro = {
  estado: 'ok' | 'pendiente' | 'sin_club' | 'elegir'
  perfil: {
    id: string; username: string; role: 'player' | 'admin' | 'superadmin'
    avatar_url: string | null; baneado: boolean; aprobado: boolean
    /** Tiene el uniforme propio marcado. Solo el suyo: el de otros no se publica. */
    uniform: boolean
  } | null
  club: { id: string; slug: string; nombre: string } | null
  clubes: EstadoClub[]
  operador: boolean
}

export type MiembroCliente = {
  perfil: NonNullable<RespuestaMiembro['perfil']>
  club: NonNullable<RespuestaMiembro['club']>
  clubes: EstadoClub[]
  operador: boolean
}

export const SIN_CONEXION = 'No pudimos cargar tu club. Revisa tu conexión e intenta de nuevo.'

/**
 * null = ya está redirigiendo. Solo se redirige con una respuesta clara del
 * servidor (401 → /login; otro estado → /clubes): un corte de red o un 5xx no
 * dice nada sobre la persona, así que se reintenta una vez y luego lanza.
 */
export async function cargarMiembro(): Promise<MiembroCliente | null> {
  for (let intento = 0; intento < 2; intento++) {
    if (intento) await new Promise(r => setTimeout(r, 1000))
    const res = await fetch('/api/miembro', { cache: 'no-store' }).catch(() => null)
    if (res?.status === 401) {
      window.location.href = '/login'
      return null
    }
    const d = res?.ok ? (await res.json().catch(() => null)) as RespuestaMiembro | null : null
    if (!d?.estado) continue
    if (d.estado !== 'ok' || !d.perfil || !d.club) {
      window.location.href = '/clubes'
      return null
    }
    return { perfil: d.perfil, club: d.club, clubes: d.clubes, operador: d.operador }
  }
  throw new Error(SIN_CONEXION)
}
