// Dos clubes con de todo. Cada texto privado del club B lleva "zzb" para poder
// reconocerlo en cualquier respuesta; lo público de B (nombre y enlace) no.
import crypto from 'node:crypto'

export const A = 'a0000000-0000-0000-0000-000000000001' // el club por defecto (MBA)
export const B = 'b0000000-0000-0000-0000-00000000000b'
export const SLUG = { a: 'mba', b: 'pubb' }

const uid = (club, n) => `${club.repeat(8)}-0000-4000-8000-${String(n).padStart(12, '0')}`
export const ROLES = ['super', 'admin', 'jug', 'jug2', 'jug3', 'pend', 'ban']

/** ids de cada club; `club` es 'a' o 'b'. */
export function ids(club) {
  const c = club === 'a' ? 'a' : 'b'
  const u = n => uid(c, n)
  return {
    super: u(1), admin: u(2), jug: u(3), jug2: u(4), jug3: u(5), pend: u(6), ban: u(7),
    futuro: u(100), pasado: u(101), votacion: u(102),
    eq1: u(200), eq2: u(201), eqp1: u(202), eqp2: u(203),
    insJug: u(300), insEspera: u(302), invitado: u(400), fondo: u(500), feedback: u(600), guardado: u(700),
  }
}
export const P_USER = uid('c', 1)          // jugador en A, admin en B
export const P_EN_B = uid('d', 1)
export const OPERADOR = uid('e', 1)        // sin perfil en ningún club
export const NUEVO = uid('e', 2)           // cuenta sin perfil, para "pedir unirme"
export const userId = rol => rol === 'P' ? P_USER : rol === 'op' ? OPERADOR : rol === 'nuevo' ? NUEVO : ids('a')[rol]

const ecdh = () => {
  const k = crypto.createECDH('prime256v1'); k.generateKeys()
  return { p256dh: k.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') }
}
const LLAVES = ecdh()

const q = v => v === null || v === undefined ? 'null'
  : typeof v === 'number' || typeof v === 'boolean' ? String(v)
  : "'" + (typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/'/g, "''") + "'"
const lista = a => "array[" + a.map(q) + "]::text[]"

function inserta(tabla, filas) {
  return filas.map(f => `insert into public.${tabla} (${Object.keys(f)}) values (${Object.values(f).map(v => Array.isArray(v) && v.every(x => typeof x === 'string') && v.sql !== false ? lista(v) : q(v))});`).join('\n')
}
const json = a => Object.assign(a, { sql: false })

const dia = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)

function deClub(k) {
  const club_id = k === 'a' ? A : B
  const I = ids(k), m = k === 'a' ? 'aaa' : 'zzb'
  const perfil = (rol, extra = {}) => ({
    id: I[rol], user_id: I[rol], club_id, username: `${m}_${rol}`, email: `${m}_${rol}@${m}.test`,
    ip_registro: k === 'a' ? '198.51.100.1' : '203.0.113.99', aprobado: true, role: 'player', uniform: true,
    habilidad: k === 'a' ? 3.111 : 4.444, posicion: 'medio', posiciones: ['medio'],
    created_at: '2026-01-01T00:00:00Z', ...extra,
  })
  const perfiles = [
    perfil('super', { role: 'superadmin' }), perfil('admin', { role: 'admin' }), perfil('jug'),
    perfil('jug2'), perfil('jug3'), perfil('pend', { aprobado: false }),
    perfil('ban', { baneado: true, razon_ban: `${m}Razon` }),
    k === 'a'
      ? perfil('jug', { id: P_USER, user_id: P_USER, username: 'aaa_p', email: 'p@personas.test' })
      : perfil('jug', { id: P_EN_B, user_id: P_USER, username: 'zzb_p', email: 'p@personas.test', role: 'admin' }),
  ]
  const partido = (id, fecha, extra) => ({
    id, club_id, fecha, dia_semana: 'martes', hora: '19:00', hora_apertura: '00:01', dias_antes_apertura: 14,
    cupos_total: 4, lugar: `${m}Cancha`, jugado: null, notif_apertura_sent: true, ...extra,
  })
  const ins = (n, partido_id, player_id, extra = {}) => ({ id: uid(k, 300 + n), club_id, partido_id, player_id, estado: 'confirmado', ...extra })
  const equipo = (id, partido_id, nombre, color) => ({ id, club_id, partido_id, nombre, color, confirmado: false })
  const ej = (n, equipo_id, player_id) => ({ id: uid(k, 800 + n), club_id, equipo_id, player_id })
  const pie = { club_id, partido_id: I.pasado }

  return [
    inserta('profiles', perfiles),
    inserta('partidos', [
      partido(I.futuro, dia(3)),
      partido(I.pasado, dia(-10), { jugado: true, resultado: 'blanco', goles_a: 5, goles_b: 3, equipos_confirmados: true, evaluaciones_ya_abiertas: true, foto_url: `https://x.test/${m}foto.webp` }),
      partido(I.votacion, dia(-1), { jugado: true, evaluaciones_abiertas: true, evaluaciones_ya_abiertas: true }),
    ]),
    inserta('inscripciones', [
      ins(0, I.futuro, I.jug), ins(1, I.futuro, I.jug2), ins(2, I.futuro, I.jug3, { estado: 'espera', posicion_espera: 1 }),
      ins(3, I.pasado, I.jug), ins(4, I.pasado, I.jug2),
      ins(5, I.votacion, I.jug), ins(6, I.votacion, I.jug2), ins(7, I.votacion, I.super),
    ]),
    inserta('equipos', [
      equipo(I.eq1, I.futuro, 'A', 'blanco'), equipo(I.eq2, I.futuro, 'B', 'negro'),
      equipo(I.eqp1, I.pasado, 'A', 'blanco'), equipo(I.eqp2, I.pasado, 'B', 'negro'),
    ]),
    inserta('equipo_jugadores', [ej(0, I.eq1, I.jug), ej(1, I.eq2, I.jug2), ej(2, I.eqp1, I.jug), ej(3, I.eqp2, I.jug2)]),
    inserta('invitados', [{ id: I.invitado, club_id, partido_id: I.futuro, player_id: I.jug, nombre: `${m}Invitado`, email: `inv@${m}.test`, estado: 'espera', posicion_espera: 1 }]),
    inserta('votos_reconocimiento', [{ id: uid(k, 900), club_id, partido_id: I.votacion, votante_id: I.jug2, votado_id: I.jug, categoria: 'mvp' },
      { id: uid(k, 901), ...pie, votante_id: I.jug, votado_id: I.jug2, categoria: 'mvp' }]),
    inserta('player_thumbs', [{ id: uid(k, 910), ...pie, votante_id: I.jug, votado_id: I.jug2, value: 1 }]),
    inserta('player_badges', [{ id: uid(k, 920), ...pie, player_id: I.jug2, badge_id: 'mvp', badge_emoji: '*', badge_nombre: `${m}Badge`, votos: 3 }]),
    inserta('badges_revocados', [{ id: uid(k, 930), ...pie, player_id: I.jug, badge_id: 'goleador', motivo: `${m}Motivo` }]),
    inserta('rating_events', [I.jug, I.jug2].map((player_id, n) => ({ id: uid(k, 940 + n), ...pie, player_id, delta: 0.02, motivos: json(['jugó', 'ganó']), rating_after: k === 'a' ? 3.111 : 4.444 }))),
    inserta('fondo_movimientos', [
      { id: I.fondo, club_id, fecha: dia(-10), tipo: 'aporte', monto: k === 'a' ? 1111111 : 7654321, partido_id: I.pasado, encargado_id: I.jug, concepto: `${m}Aporte` },
      { id: uid(k, 501), club_id, fecha: dia(-5), tipo: 'gasto', monto: -10, partido_id: null, encargado_id: I.jug, concepto: `${m}Gasto` },
    ]),
    inserta('balancer_feedback', [{ id: I.feedback, club_id, feedback: `${m}Feedback`, admin_id: I.admin }]),
    inserta('player_knowledge', [{ id: uid(k, 610), club_id, username: `${m}_jug`, notes: `${m}Nota` }]),
    inserta('invitados_guardados', [{ id: I.guardado, club_id, player_id: I.jug, nombre: `${m}Guardado`, email: `g@${m}.test` }]),
    inserta('alineacion_votos', [{ id: uid(k, 620), club_id, partido_id: I.futuro, player_id: I.jug2, voto: -1, comentario: `${m}Comentario` }]),
    inserta('push_subscriptions', ['super', 'admin', 'jug', 'jug2', 'jug3'].map((r, n) => ({ id: uid(k, 630 + n), club_id, player_id: I[r], endpoint: `https://${m}.push.test/${r}`, ...LLAVES }))),
    inserta('notificaciones_pendientes', [{ id: uid(k, 640), club_id, player_id: I.jug, email: `${m}_jug@${m}.test`, username: `${m}_jug`, partido_id: I.futuro, fecha_partido: dia(3), tipo: 'promovido', enviado: true }]),
    inserta('activity_log', [{ id: uid(k, 650), club_id, user_id: I.jug, username: `${m}_jug`, accion: 'baja_partido', detalles: { partido_id: I.pasado, nota: `${m}Log` }, ip: k === 'a' ? '198.51.100.1' : '203.0.113.99' }]),
    inserta('app_settings', [
      { club_id, key: 'ubicaciones', value: JSON.stringify(`${m}Ubicacion`) },
      { club_id, key: 'badges', value: [
        { id: 'mvp', emoji: '*', nombre: `${m}BadgeMvp`, signo: 'positivo' },
        { id: 'goleador', emoji: '*', nombre: `${m}BadgeGol`, signo: 'positivo' },
      ] },
      { club_id, key: 'partidos_recurrentes', value: [
        { id: uid(k, 660), dia: 2, hora: '19:00', hora_apertura: '10:00', dias_antes: 2, cupos: 14, tipo: 'normal', lugar: `${m}Cancha`, desde: dia(0), creado_hasta: dia(60) },
      ] },
      { club_id, key: 'wrapped_publico', value: 'true' },
      { club_id, key: 'usar_invitados', value: 'true' },
    ]),
  ].join('\n')
}

export async function sembrar(db) {
  const tablas = (await db.query(`select tablename from pg_tables where schemaname = 'public'`)).rows.map(r => r.tablename)
  const usuarios = [
    ...['a', 'b'].flatMap(k => ROLES.map(r => [ids(k)[r], `${k === 'a' ? 'aaa' : 'zzb'}_${r}@${k === 'a' ? 'aaa' : 'zzb'}.test`])),
    [P_USER, 'p@personas.test'], [OPERADOR, 'op@plataforma.test'], [NUEVO, 'nuevo@personas.test'],
  ]
  await db.exec(`truncate ${[...tablas.map(t => 'public.' + t), 'auth.users']} cascade;
  insert into public.clubs (id, nombre, slug, ciudad) values ('${A}', 'aaaClub', 'mba', 'aaaCiudad'), ('${B}', 'PubB Club', 'pubb', 'pubCiudad');
  ${usuarios.map(([id, email]) => `insert into auth.users (id, email) values ('${id}', '${email}');`).join('\n')}
  delete from public.profiles;
  ${deClub('a')}
  ${deClub('b')}
  insert into public.plataforma_operadores (user_id) values ('${OPERADOR}');`)
}

/** Todo lo que no puede aparecer ante alguien que no es del club B. */
export const MARCAS_B = [
  'zzb', '7654321', '4.444', '203.0.113.99',
  ...Object.values(ids('b')), P_EN_B,
]
