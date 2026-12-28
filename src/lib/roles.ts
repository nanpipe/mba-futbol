// Mandar en el panel se ve con el acento del club, igual para los dos roles; cuál
// de los dos es se lee escrito. Ámbar es "falta algo" y morado es minitorneo.

export interface ColorRol {
  acento: string
  fondo: string
  borde: string
  /** Cómo se escribe el rol donde sí se escribe. null = no se muestra. */
  etiqueta: string | null
}

export const COLOR_ROL: Record<string, ColorRol> = {
  superadmin: { acento: 'var(--accent)', fondo: 'var(--bg-card)', borde: 'var(--border)', etiqueta: 'SUPERADMIN' },
  admin:      { acento: 'var(--accent)', fondo: 'var(--bg-card)', borde: 'var(--border)', etiqueta: 'ADMIN' },
  player:     { acento: 'var(--primary)', fondo: 'var(--bg-card)', borde: 'var(--border)', etiqueta: null },
}

export const colorDeRol = (role: string): ColorRol => COLOR_ROL[role] ?? COLOR_ROL.player
