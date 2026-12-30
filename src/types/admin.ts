// Shared types for the admin panel

export interface Player {
  id: string
  username: string
  email: string
  role: string
  baneado: boolean
  aprobado: boolean
  uniform: boolean
  fecha_liberacion: string | null
  razon_ban: string | null
  ip_registro: string | null
  created_at: string
  avatar_url: string | null
  numero?: number | null
  habilidad: number | null
  ausente_desde?: string | null
  ausente_hasta?: string | null
}

export interface ActivityLog {
  id: string
  user_id: string | null
  username: string | null
  accion: string
  detalles: Record<string, unknown> | null
  ip: string | null
  created_at: string
}

export interface Invitado {
  id: string
  nombre: string
  estado: 'espera' | 'confirmado'
  posicion_espera: number | null
  player_id: string
  profiles: { username: string }
}

export interface Inscripcion {
  id: string
  estado: 'confirmado' | 'espera'
  posicion_espera: number | null
  partido_id: string
  created_at: string
  profiles: { username: string; id: string }
  partidos: { fecha: string; dia_semana: string }
  added_by_profile: { username: string } | null
}

export interface JugadorEquipo {
  id: string
  username: string
  avatar_url: string | null
  numero?: number | null
  posicion: string
  posiciones?: string[] | null
  habilidad: number
}

export interface Partido {
  id: string
  fecha: string
  dia_semana: string
  hora?: string
  cupos_total: number
  hora_apertura?: string
  dias_antes_apertura?: number
  inscripciones: { estado: string }[]
  invitados: { estado: string }[]
  evaluaciones_abiertas?: boolean
  evaluaciones_ya_abiertas?: boolean
  equipos_confirmados?: boolean
  resultado?: string | null
  goles_a?: number | null
  goles_b?: number | null
  notif_apertura_sent?: boolean
  notif_apertura_at?: string | null
  notif_recordatorio_at?: string | null
  tipo?: 'normal' | 'minitorneo'
  lugar?: string | null
  camiseta_propia?: boolean
  /** Un color por equipo: dos, o de 3 a 6 en un minitorneo. */
  colores: string[]
  puntos?: number[] | null
}

export interface HistorialPartido {
  id: string
  fecha: string
  dia_semana: string
  hora?: string | null
  jugado?: boolean | null
  resultado: string | null
  goles_a: number | null
  goles_b: number | null
  puntos: number[] | null
  votacion_desde: string | null
  equipos_confirmados: boolean
  evaluaciones_abiertas: boolean
  foto_url: string | null
  cupos_total: number
  colores: string[]
  tipo?: 'normal' | 'minitorneo'
  inscripciones: { estado: string }[]
  player_badges: {
    badge_id: string
    player_id: string
    badge_emoji: string
    badge_nombre: string
    votos: number | null
    profiles: { username: string } | null
  }[]
}

/** Callback type used by tabs to run admin API actions */
export type AdminAction = (accion: string, extra: Record<string, string | boolean | string[] | number[] | number>, deshacer?: { accion: string; extra: Record<string, string | boolean> }) => Promise<boolean>
