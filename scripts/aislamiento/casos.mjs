// Un caso por ruta y acción. `I` son los ids de un club; la prueba los cambia
// por los del otro. `q` es quién hace el control positivo (con ids propios):
//   cambia → A debe quedar distinto · ve → la respuesta debe traer ese texto
//   espera → estado esperado (defecto 2xx)
const fecha = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(8)])
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(16)])

const form = (campos, bytes, tipo) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(campos)) f.set(k, v)
  f.set('file', new Blob([bytes], { type: tipo }), 'x')
  return f
}

const get = (ruta, extra, ctl) => ({ ruta, m: 'GET', url: I => `/api/${ruta}${extra ? extra(I) : ''}`, ...ctl })
const env = (m, ruta, body, ctl) => ({ ruta, m, url: () => `/api/${ruta}`, body, ...ctl })

const adminGet = (accion, extra = () => '', ctl = {}) =>
  ({ ruta: 'admin', nombre: `GET ${accion}`, m: 'GET', url: I => `/api/admin?accion=${accion}${extra(I)}`, q: 'admin', ...ctl })
const adminPost = (accion, body = () => ({}), ctl = {}) =>
  ({ ruta: 'admin', nombre: `POST ${accion}`, accion, m: 'POST', url: () => '/api/admin', body: I => ({ accion, ...body(I) }), q: 'super', cambia: true, ...ctl })
const jugador = accion => adminPost(accion, I => ({ player_id: I.jug2 }))

export const CASOS = [
  adminGet('logs', undefined, { ve: 'aaa_jug' }),
  adminGet('pendientes', undefined, { ve: 'aaa_pend' }),
  adminGet('jugadores', undefined, { ve: 'aaa_jug' }),
  adminGet('push_subs', undefined, { ve: 'player_ids' }),
  adminGet('cierre_pendiente'),
  adminGet('perfil_jugador', I => `&player_id=${I.jug}`, { ve: 'aaa_jug' }),
  adminGet('avatares', undefined, { q: 'super', ve: 'jugadores' }),
  adminGet('progreso_votaciones', undefined, { ve: 'progreso' }),
  adminGet('fondo', undefined, { ve: 'aaaAporte' }),
  adminGet('settings', undefined, { ve: 'aaaUbicacion' }),

  adminPost('aprobar_jugador', I => ({ player_id: I.pend })),
  adminPost('rechazar_jugador', I => ({ player_id: I.pend })),
  jugador('eliminar_jugador'),
  adminPost('banear', I => ({ player_id: I.jug2, razon: 'prueba' })),
  adminPost('liberar', I => ({ player_id: I.ban })),
  adminPost('remover_partido', I => ({ player_id: I.jug, partido_id: I.futuro })),
  adminPost('mover_espera', I => ({ player_id: I.jug, partido_id: I.futuro })),
  adminPost('promover_espera_manual', I => ({ inscripcion_id: I.insEspera, partido_id: I.futuro, swap_player_id: I.jug })),
  adminPost('agregar_jugador_partido', I => ({ player_id: I.admin, partido_id: I.futuro })),
  adminPost('cambiar_equipo_jugador', I => ({ player_id: I.jug, partido_id: I.futuro, equipo_id: I.eq2 })),
  adminPost('recalcular_partido', I => ({ partido_id: I.pasado })),
  adminPost('crear_partido', () => ({ fecha: fecha(9), cupos_total: 10, dias_antes_apertura: 2 })),
  adminPost('detener_recurrencia', () => ({ dia: 2 })),
  adminPost('actualizar_notif', I => ({ partido_id: I.futuro, notif_apertura_at: new Date().toISOString() })),
  adminPost('editar_partido', I => ({ partido_id: I.futuro, fecha: fecha(4), cupos_total: 8, dias_antes_apertura: 3 })),
  adminPost('eliminar_partido', I => ({ partido_id: I.futuro })),
  adminPost('enviar_recuperacion', I => ({ player_id: I.jug }), { cambia: false, ve: 'Enlace enviado' }),
  jugador('toggle_uniform'),
  adminPost('marcar_ausencia', I => ({ player_id: I.jug, hasta: fecha(5) })),
  adminPost('actualizar_posicion', I => ({ player_id: I.jug, posiciones: ['defensa'] })),
  adminPost('cerrar_partido', I => ({ partido_id: I.futuro, jugado: false })),
  adminPost('cerrar_partido', I => ({ partido_id: I.futuro, jugado: true, goles_a: 2, goles_b: 1 }), { nombre: 'POST cerrar_partido (jugado)' }),
  adminPost('registrar_resultado', I => ({ partido_id: I.pasado, goles_a: 2, goles_b: 1 })),
  adminPost('forzar_notif_apertura', I => ({ partido_id: I.futuro }), { cambia: false, ve: 'apertura' }),
  adminPost('abrir_evaluaciones', I => ({ partido_id: I.pasado })),
  adminPost('recalcular_ratings', () => ({ reiniciar: true })),
  adminPost('quitar_badge', I => ({ partido_id: I.pasado, player_id: I.jug2, badge_id: 'mvp' })),
  adminPost('restaurar_badge', I => ({ partido_id: I.pasado, player_id: I.jug, badge_id: 'goleador' })),
  adminPost('fondo_partido', I => ({ partido_id: I.votacion, tipo: 'aporte', monto: 5000, encargado_id: I.jug })),
  adminPost('fondo_gasto', I => ({ fecha: fecha(0), monto: 100, concepto: 'agua', encargado_id: I.jug })),
  adminPost('fondo_ajuste', () => ({ fecha: fecha(0), monto: -100, concepto: 'cuadre' })),
  adminPost('fondo_borrar', I => ({ id: I.fondo })),
  adminPost('guardar_foto_partido', I => ({ partido_id: I.futuro, foto_url: 'https://x.test/nueva.webp' })),
  adminPost('guardar_setting', () => ({ key: 'usar_uniforme', value: false })),
  adminPost('guardar_badges', () => ({ badges: [{ id: 'mvp', emoji: '*', nombre: 'Nuevo', signo: 'positivo' }] })),
  adminPost('guardar_tiers', () => ({ tiers: [{ label: 'Todos', min: 1 }] })),
  adminPost('guardar_tema', () => ({ tema: { primario: '#111111', acento: '#222222', fondo: 'noche' } })),
  adminPost('enviar_email_prueba', () => ({ email: 'prueba@aaa.test' }), { cambia: false, ve: 'enviado' }),
  adminPost('enviar_notif_prueba', undefined, { cambia: false, ve: 'subsTotal' }),
  adminPost('aviso_mudanza', undefined, { cambia: false, ve: 'Correo enviado' }),
  adminPost('disparar_cron', undefined, { cambia: false, ve: '"ok":true' }),

  get('alineacion-votos', I => `?partido_id=${I.futuro}`, { q: 'admin', ve: 'aaaComentario' }),
  env('POST', 'alineacion-votos', I => ({ partido_id: I.futuro, voto: 1 }), { q: 'jug', cambia: true }),
  get('auth/callback', () => '?code=x&next=/', { q: 'jug', espera: 307 }),
  env('POST', 'auth/log-login', () => ({}), { q: 'jug' }),
  env('POST', 'auth/recuperar-usuario', I => ({ email: I.correo }), { q: 'jug', correoPropio: true }),
  env('POST', 'auth/resolver', I => ({ accion: 'username_disponible', valor: I.usuario }), { q: 'jug', nombre: 'username_disponible', ve: 'disponible' }),
  env('POST', 'auth/resolver', I => ({ accion: 'entrar', valor: I.usuario, password: 'buena' }), { q: 'jug', nombre: 'entrar', ve: '"ok":true' }),
  env('POST', 'auth/resolver', I => ({ accion: 'recuperar', valor: I.usuario }), { q: 'jug', nombre: 'recuperar', ve: '"ok":true' }),
  env('POST', 'auth/stamp-registro', () => ({}), { q: 'jug' }),
  get('balancer-feedback', undefined, { q: 'admin', ve: 'aaaFeedback' }),
  env('POST', 'balancer-feedback', () => ({ feedback: 'otra nota' }), { q: 'admin', cambia: true }),
  env('DELETE', 'balancer-feedback', I => ({ id: I.feedback }), { q: 'admin', cambia: true }),
  get('club', undefined, { q: 'jug', ve: 'aaaCiudad' }),
  get('cron/cupos', undefined, { q: 'super', espera: 401 }),
  get('cron/notificaciones', undefined, { q: 'super', espera: 401 }),
  get('equipos', I => `?partido_id=${I.futuro}`, { q: 'jug', ve: 'aaa_jug' }),
  env('POST', 'equipos', I => ({ accion: 'balancear', partido_id: I.futuro }), { q: 'admin', nombre: 'balancear', ve: 'aaa_' }),
  env('POST', 'equipos', I => ({ accion: 'guardar', partido_id: I.futuro, equipoA: [{ id: I.jug2 }], equipoB: [{ id: I.jug }] }), { q: 'admin', nombre: 'guardar', cambia: true }),
  env('POST', 'equipos', I => ({ accion: 'confirmar', partido_id: I.futuro }), { q: 'admin', nombre: 'confirmar', cambia: true }),
  env('POST', 'equipos', I => ({ accion: 'resetear', partido_id: I.futuro }), { q: 'admin', nombre: 'resetear', cambia: true }),
  env('POST', 'equipos', I => ({ accion: 'guardar_rotacion', partido_id: I.futuro, rotaciones: [{ equipo_id: I.eq1, color: 'morado', portero_fijo: false, portero_fijo_id: null, rotacion_banca: ['x'], rotacion_portero: [] }] }), { q: 'admin', nombre: 'guardar_rotacion', cambia: true }),
  get('evaluaciones', I => `?partido_id=${I.votacion}`, { q: 'jug', ve: 'aaa_jug2' }),
  get('evaluaciones', I => `?partido_id=${I.pasado}`, { q: 'jug', nombre: 'GET (cerrada)', ve: 'resultados' }),
  env('POST', 'evaluaciones', I => ({ partido_id: I.votacion, votos: [{ categoria: 'goleador', votado_id: I.jug2 }], thumbs: [{ votado_id: I.jug2, value: 1 }] }), { q: 'jug', cambia: true }),
  env('PUT', 'evaluaciones', I => ({ partido_id: I.votacion }), { q: 'admin', cambia: true }),
  env('PATCH', 'evaluaciones', I => ({ partido_id: I.pasado }), { q: 'admin', cambia: true }),
  get('health', undefined, { q: 'jug' }),
  get('historial', undefined, { q: 'jug', ve: 'aaaCancha' }),
  get('historial', I => `?jugador=${I.jug}`, { q: 'jug', nombre: 'GET ?jugador', ve: 'aaaCancha' }),
  get('historial', I => `?jugador=${I.jug}&rival=${I.jug2}`, { q: 'jug', nombre: 'GET ?jugador&rival', ve: 'cruce' }),
  env('POST', 'inscripciones', I => ({ partido_id: I.futuro }), { q: 'admin', cambia: true }),
  env('DELETE', 'inscripciones', I => ({ partido_id: I.futuro }), { q: 'jug', cambia: true }),
  env('POST', 'invitados', I => ({ partido_id: I.futuro, nombre: 'Primo Nuevo', guardar: true }), { q: 'jug', cambia: true }),
  env('DELETE', 'invitados', I => ({ invitado_id: I.invitado }), { q: 'jug', cambia: true }),
  env('PATCH', 'invitados', I => ({ invitado_id: I.invitado }), { q: 'admin', cambia: true }),
  get('invitados-guardados', undefined, { q: 'jug', ve: 'aaaGuardado' }),
  env('POST', 'invitados-guardados', () => ({ nombre: 'Otro Primo' }), { q: 'jug', cambia: true }),
  env('PATCH', 'invitados-guardados', I => ({ id: I.guardado, nombre: 'Renombrado' }), { q: 'jug', cambia: true }),
  env('DELETE', 'invitados-guardados', I => ({ id: I.guardado }), { q: 'jug', cambia: true }),
  get('miembro', undefined, { q: 'jug', ve: 'aaa_jug' }),
  // `conocida`: problemas esperados (por diseño); cualquier otro sigue siendo fuga.
  env('POST', 'miembro', () => ({ accion: 'unirse', username: 'recien' }), { q: 'nuevo', cambia: true, conocida: { si: /^(cambió B: activity_log, profiles$|intentó enviar push)/, motivo: 'con el enlace de B cualquiera con cuenta puede PEDIR entrar (queda pendiente y avisa a sus admins)' } }),
  env('POST', 'notify', () => ({}), { q: 'super', espera: 403 }),
  env('POST', 'notify/signup', I => ({ username: I.usuario }), { q: 'jug' }),
  env('PATCH', 'perfil', () => ({ posiciones: ['defensa'] }), { q: 'jug', cambia: true }),
  get('puntaje', undefined, { q: 'jug', ve: 'reglas' }),
  env('POST', 'push/subscribe', () => ({ endpoint: 'https://fcm.googleapis.com/nuevo', keys: { p256dh: 'p', auth: 'a' } }), { q: 'jug', cambia: true }),
  env('DELETE', 'push/subscribe', I => ({ endpoint: I.endpoint }), { q: 'jug', cambia: true }),
  env('POST', 'push/test', I => ({ player_id: I.jug }), { q: 'admin', nombre: 'jugador', espera: 400, intenta: 'aaa.push.test' }),
  env('POST', 'push/test', I => ({ group: 'confirmados', partido_id: I.futuro }), { q: 'admin', nombre: 'confirmados', espera: 400, intenta: 'aaa.push.test' }),
  env('POST', 'push/test', I => ({ group: 'espera', partido_id: I.futuro }), { q: 'admin', nombre: 'espera', espera: 400, intenta: 'aaa.push.test' }),
  env('POST', 'push/test', I => ({ group: 'todos_partido', partido_id: I.futuro }), { q: 'admin', nombre: 'todos_partido', espera: 400, intenta: 'aaa.push.test' }),
  get('wrapped', () => '?estado=1', { q: 'jug', nombre: 'estado', ve: 'visible' }),
  get('wrapped', I => `?jugador=${I.usuario}`, { q: 'admin', ve: 'aaa_jug' }),
  { ruta: 'admin/avatar', m: 'POST', url: () => '/api/admin/avatar', form: I => form({ player_id: I.jug }, WEBP, 'image/webp'), q: 'super', cambia: true },
  { ruta: 'admin/foto', m: 'POST', url: () => '/api/admin/foto', form: I => form({ partido_id: I.futuro }, PNG, 'image/png'), q: 'admin', cambia: true },
]
