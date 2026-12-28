/**
 * El slug de un club vive en la misma raíz que las pantallas
 * (futbolmba.com/<slug>), así que no puede llamarse como ninguna de ellas.
 * Al crear una ruta nueva de primer nivel en src/app, agregarla aquí.
 */
export const SLUGS_RESERVADOS: ReadonlySet<string> = new Set([
  // Las que existen
  'actualizar-password', 'admin', 'api', 'ayuda', 'clubes', 'evaluar', 'historial', 'login',
  'mudanza', 'perfil', 'puntaje', 'recuperar', 'registro',
  // Las que vienen o no conviene regalar
  'ajustes', 'app', 'assets', 'auth', 'club', 'favicon', 'icon', 'manifest',
  'plataforma', 'privacidad', 'public', 'robots', 'sitemap', 'soporte', 'staging',
  'static', 'sw', 'terminos', 'unirse', 'wrapped', 'www',
])

/** La dirección anterior de la app: ahí solo queda la pantalla /mudanza. */
export const HOST_VIEJO = 'mba-futbol.vercel.app'

const FORMATO = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])$/

export function slugValido(s: string): boolean {
  return FORMATO.test(s) && !SLUGS_RESERVADOS.has(s)
}
