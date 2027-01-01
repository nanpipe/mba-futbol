#!/usr/bin/env node
// Prueba de carga y perfil de rutas: la app COMPILADA (next build + next start)
// contra el Postgres de prueba de scripts/aislamiento, sin red y sin .env.
//
//   node scripts/carga/correr.mjs [--usuarios=100] [--latencia=30] [--sin-build]
//
// Entre Next y el Supabase de mentira va un proxy que cuenta las consultas y
// agrega `--latencia` ms a cada una, para simular el viaje Vercel → Supabase:
// así una ruta que hace 8 consultas en fila se nota aunque la base sea local.
//
// Ojo al leer los tiempos: el Supabase de mentira atiende UNA consulta a la vez
// (PGlite, una conexión). Con 100 usuarios a la vez esa fila es el cuello de
// botella, no Next; sirve para comparar rutas y comprobar que nada se rompe ni
// se sobrevende, no como cifra de producción.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import http from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { crearBase, iniciar } from '../aislamiento/supabase.mjs'
import { sembrar, ids, A, SLUG } from '../aislamiento/datos.mjs'

const AQUI = import.meta.dirname
const REPO = path.resolve(AQUI, '../..')
const arg = (k, d) => Number(process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1] ?? d)
const USUARIOS = arg('usuarios', 100)
const LATENCIA = arg('latencia', 30)
const SIN_BUILD = process.argv.includes('--sin-build')
const GUARD = path.join(REPO, 'scripts/aislamiento/guard.cjs')
const webpush = createRequire(path.join(REPO, 'package.json'))('web-push')

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = c => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ exp: 4102444800, ...c })}.firma`
const ANON = jwt({ role: 'anon' }), SERVICE = jwt({ role: 'service_role' })
const dia = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
const uidN = (p, n) => `${p}-0000-4000-8000-${String(n).padStart(12, '0')}`
const jugadorId = n => uidN('ffffffff', n + 1)
const PARTIDO = uidN('fffffffe', 1)
const I = ids('a')

// ── Base con un club grande ────────────────────────────────────────────────
const db = await crearBase(path.join(REPO, 'supabase/staging/esquema.sql'))
await sembrar(db)
const mock = await iniciar({ db, serviceKey: SERVICE })
const sqlq = v => v === null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`

async function sembrarCarga() {
  const filas = []
  for (let n = 0; n < USUARIOS; n++) {
    const id = jugadorId(n)
    filas.push(`insert into auth.users (id, email) values ('${id}', 'carga${n + 1}@carga.test');`)
    filas.push(`insert into public.profiles (id, user_id, club_id, username, email, ip_registro, aprobado, role, uniform, habilidad, posicion, posiciones, created_at)
      values ('${id}', '${id}', '${A}', 'carga${n + 1}', 'carga${n + 1}@carga.test', '198.51.100.9', true, 'player', ${n % 10 >= 3}, 2.5, 'medio', array['medio'], '2026-01-01T00:00:00Z')
      on conflict (id) do update set club_id = excluded.club_id, username = excluded.username, aprobado = true, role = 'player', habilidad = 2.5, uniform = ${n % 10 >= 3};`)
  }
  // Un partido con la inscripción abierta ya (abre 14 días antes, a las 00:01).
  filas.push(`insert into public.partidos (id, club_id, fecha, dia_semana, hora, hora_apertura, dias_antes_apertura, cupos_total, lugar, jugado, notif_apertura_sent)
    values ('${PARTIDO}', '${A}', '${dia(1)}', 'martes', '19:00', '00:01', 14, 14, 'Cancha carga', null, true);`)
  // Un año de historia: 45 partidos de 14 jugadores, con puntaje, premios y goles.
  for (let k = 0; k < 45; k++) {
    const pid = uidN('fffffffd', k + 1)
    filas.push(`insert into public.partidos (id, club_id, fecha, dia_semana, hora, hora_apertura, dias_antes_apertura, cupos_total, lugar, jugado, notif_apertura_sent, goles_a, goles_b)
      values ('${pid}', '${A}', '${dia(-7 * (k + 1))}', 'martes', '19:00', '00:01', 14, 14, 'Cancha carga', true, true, ${k % 7}, ${(k * 3) % 6});`)
    for (let j = 0; j < 14; j++) {
      const n = (k * 5 + j) % USUARIOS, id = jugadorId(n)
      filas.push(`insert into public.inscripciones (club_id, partido_id, player_id, estado) values ('${A}', '${pid}', '${id}', 'confirmado');`)
      filas.push(`insert into public.rating_events (club_id, partido_id, player_id, delta, motivos, rating_after) values ('${A}', '${pid}', '${id}', 0.02, '${JSON.stringify(['jugó', j < 7 ? 'ganó' : 'perdió'])}'::jsonb, 2.5);`)
    }
    for (let j = 0; j < 3; j++) {
      filas.push(`insert into public.player_badges (club_id, partido_id, player_id, badge_id, badge_emoji, badge_nombre, votos) values ('${A}', '${pid}', '${jugadorId((k * 5 + j) % USUARIOS)}', ${sqlq(['mvp', 'goleador', 'portero'][j])}, '*', 'Premio', 3);`)
      filas.push(`insert into public.goles (club_id, partido_id, player_id, goles, asistencias) values ('${A}', '${pid}', '${jugadorId((k * 5 + j) % USUARIOS)}', 1, 0) on conflict do nothing;`)
    }
  }
  for (const f of filas) await mock.enFila(() => db.exec(f)).catch(e => { console.log('siembra falló:', e.message, '\n', f.slice(0, 300)); process.exit(1) })
}
await sembrarCarga()
// Para probar el camino de antes (sin 20270106 corrida).
if (process.argv.includes('--sin-migracion')) {
  await mock.enFila(() => db.exec('drop function if exists public.inscribir_en_espera(uuid, uuid, uuid); drop function if exists public.renumerar_espera(uuid);'))
  console.log('(sin las funciones de 20270106: camino de antes)')
}

// ── Proxy que cuenta y demora ──────────────────────────────────────────────
const destino = new URL(mock.url)
let consultas = 0
let registro = null
const proxy = http.createServer((req, res) => {
  consultas++
  if (registro) registro.push(`${req.method} ${decodeURIComponent(req.url).slice(0, 110)}`)
  const trozos = []
  req.on('data', c => trozos.push(c))
  req.on('end', () => setTimeout(() => {
    const p = http.request({ host: destino.hostname, port: destino.port, path: req.url, method: req.method, headers: req.headers }, r => {
      res.writeHead(r.statusCode, r.headers); r.pipe(res)
    })
    p.on('error', () => { res.writeHead(502).end() })
    p.end(Buffer.concat(trozos))
  }, LATENCIA))
})
const libre = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)) }) })
const pProxy = 39171 // fijo por lo mismo: NEXT_PUBLIC_SUPABASE_URL queda escrito en el build
await new Promise(r => proxy.listen(pProxy, '127.0.0.1', r))
const SUPA = `http://127.0.0.1:${pProxy}`

// ── Next compilado, en una copia sin .env ──────────────────────────────────
const tmp = path.join(os.tmpdir(), 'carga-app')
if (!SIN_BUILD || !fs.existsSync(path.join(tmp, '.next'))) {
  fs.rmSync(tmp, { recursive: true, force: true })
  fs.mkdirSync(tmp)
  for (const f of ['src', 'public', 'next.config.js', 'tsconfig.json', 'package.json']) {
    fs.cpSync(path.join(REPO, f), path.join(tmp, f), { recursive: true, filter: s => !path.basename(s).startsWith('.env') })
  }
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(tmp, 'node_modules'), 'junction')
}
// Puerto fijo: la dirección queda escrita en el build (origen permitido).
const puerto = 39170
const APP = `http://127.0.0.1:${puerto}`
const vapid = webpush.generateVAPIDKeys()
const ENV = {
  NEXT_PUBLIC_SUPABASE_URL: SUPA, NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE,
  NEXT_PUBLIC_SITE_URL: APP, NEXT_PUBLIC_APP_URL: APP, CRON_SECRET: 'cron-falso', INTERNAL_API_SECRET: 'falso',
  RESEND_API_KEY: 're_falsa', RESEND_BASE_URL: SUPA,
  NEXT_PUBLIC_PUSHER_APP_KEY: vapid.publicKey, PUSHER_APP_SECRET: vapid.privateKey, VAPID_SUBJECT: 'mailto:prueba@local.test',
}
const base = { PATH: process.env.PATH, HOME: process.env.HOME, ...ENV, NEXT_TELEMETRY_DISABLED: '1' }
const next = path.join(tmp, 'node_modules/next/dist/bin/next')
if (!SIN_BUILD || !fs.existsSync(path.join(tmp, '.next/BUILD_ID'))) {
  console.log('compilando (next build)…')
  const b = spawnSync(process.execPath, [next, 'build', '--webpack'], { cwd: tmp, env: base, encoding: 'utf8', maxBuffer: 64 << 20 })
  fs.writeFileSync(path.join(os.tmpdir(), 'carga-build.log'), b.stdout + b.stderr)
  if (!fs.existsSync(path.join(tmp, '.next/BUILD_ID'))) { console.log('falló el build; ver', path.join(os.tmpdir(), 'carga-build.log')); process.exit(1) }
}
const log = fs.openSync(path.join(os.tmpdir(), 'carga-next.log'), 'w')
const hijo = spawn(process.execPath, [next, 'start', '-p', String(puerto), '-H', '127.0.0.1'], {
  cwd: tmp, stdio: ['ignore', log, log], detached: true,
  env: { ...base, NODE_OPTIONS: `--require "${GUARD}"`, BLOQUEOS_LOG: path.join(os.tmpdir(), 'carga-bloqueos.log') },
})
process.on('exit', () => { try { process.kill(-hijo.pid, 'SIGKILL') } catch { /* ya salió */ } mock.cerrar(); proxy.close() })
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130))
for (let i = 0; ; i++) {
  if (await fetch(APP + '/api/health').then(r => r.ok, () => false)) break
  if (i > 120) { console.log('Next no arrancó'); process.exit(1) }
  await new Promise(r => setTimeout(r, 500))
}

// ── Peticiones ─────────────────────────────────────────────────────────────
const sesion = id => 'sb-127-auth-token=base64-' + b64({
  access_token: jwt({ sub: id, role: 'authenticated' }), refresh_token: 'r', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer',
  user: { id, aud: 'authenticated', role: 'authenticated', email: 'x@x.test' },
})
async function pedir({ m = 'GET', url, body, quien, ip }) {
  const t0 = performance.now()
  const r = await fetch(APP + url, {
    method: m, redirect: 'manual',
    headers: { cookie: `${sesion(quien)}; club=${SLUG.a}`, 'x-real-ip': ip ?? '10.0.0.1', origin: APP, ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  }).catch(e => ({ status: 0, text: async () => String(e) }))
  const texto = await r.text()
  return { status: r.status, ms: performance.now() - t0, bytes: texto.length, texto }
}
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
const r0 = n => Math.round(n)

// 0. Peso de cada pantalla en el celular (JS comprimido que baja la primera vez).
if (process.argv.includes('--pesos')) {
  const { chromium } = createRequire(path.join(REPO, 'package.json'))('playwright')
  const nav = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
  console.log('\n0) Peso de cada pantalla (primera visita, sin caché)\n')
  console.log('pantalla'.padEnd(14), 'JS KB'.padStart(7), 'CSS KB'.padStart(7), 'total KB'.padStart(9), 'archivos JS'.padStart(12))
  for (const [nombre, ruta, quien] of [['inicio', '/', jugadorId(0)], ['puntaje', '/puntaje', jugadorId(0)], ['historial', '/historial', jugadorId(0)], ['yo', '/perfil', jugadorId(0)], ['admin', '/admin', I.admin], ['login', '/login', null]]) {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })
    if (quien) await ctx.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + b64({ access_token: jwt({ sub: quien, role: 'authenticated' }), refresh_token: 'r', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: { id: quien, aud: 'authenticated', role: 'authenticated', email: 'x@x.test' } }), domain: '127.0.0.1', path: '/' }, { name: 'club', value: SLUG.a, domain: '127.0.0.1', path: '/' }])
    const page = await ctx.newPage()
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Network.enable')
    const tipos = new Map(), tam = { js: 0, css: 0, total: 0, njs: 0 }
    cdp.on('Network.responseReceived', e => tipos.set(e.requestId, e.type))
    cdp.on('Network.loadingFinished', e => {
      const t = tipos.get(e.requestId); tam.total += e.encodedDataLength
      if (t === 'Script') { tam.js += e.encodedDataLength; tam.njs++ } else if (t === 'Stylesheet') tam.css += e.encodedDataLength
    })
    await page.goto(APP + ruta, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {})
    console.log(nombre.padEnd(14), (tam.js / 1024).toFixed(0).padStart(7), (tam.css / 1024).toFixed(0).padStart(7), (tam.total / 1024).toFixed(0).padStart(9), String(tam.njs).padStart(12))
    await ctx.close()
  }
  await nav.close()
}

// 1. Perfil de cada ruta: una persona sola, consultas a Supabase por petición.
const YO = jugadorId(0)
const RUTAS = [
  ['página inicio (HTML)', { url: '/' }],
  ['página Yo (HTML)', { url: '/perfil' }],
  ['api/miembro', { url: '/api/miembro' }],
  ['api/club', { url: '/api/club' }],
  ['api/equipos', { url: `/api/equipos?partido_id=${PARTIDO}` }],
  ['api/puntaje', { url: '/api/puntaje' }],
  ['api/goles', { url: '/api/goles' }],
  ['api/historial (lista)', { url: '/api/historial?tam=20' }],
  ['api/historial (ficha)', { url: `/api/historial?tam=1&jugador=${YO}` }],
  ['api/perfil/temporadas', { url: '/api/perfil/temporadas' }],
  ['api/admin jugadores', { url: '/api/admin?accion=jugadores', quien: I.admin }],
  ['api/admin perfil_jugador', { url: `/api/admin?accion=perfil_jugador&player_id=${YO}`, quien: I.admin }],
]
console.log(`\n1) Una persona sola · latencia simulada ${LATENCIA} ms por consulta a Supabase\n`)
console.log('ruta'.padEnd(28), 'ms'.padStart(6), 'consultas'.padStart(10), 'KB'.padStart(7), ' estado')
const perfil = []
for (const [nombre, p] of RUTAS) {
  await pedir({ ...p, quien: p.quien ?? YO }) // calentar
  const tiempos = [], cons = []
  let ult
  for (let k = 0; k < 3; k++) {
    const c0 = consultas
    ult = await pedir({ ...p, quien: p.quien ?? YO, ip: `10.1.0.${k}` })
    tiempos.push(ult.ms); cons.push(consultas - c0)
  }
  const fila = { nombre, ms: r0(pct(tiempos, 0.5)), consultas: Math.min(...cons), kb: (ult.bytes / 1024).toFixed(1), estado: ult.status }
  perfil.push(fila)
  if (process.argv.includes('--detalle')) {
    registro = []; await pedir({ ...p, quien: p.quien ?? YO, ip: '10.9.9.9' })
    console.log(registro.map(x => '      · ' + x).join('\n')); registro = null
  }
  console.log(nombre.padEnd(28), String(fila.ms).padStart(6), String(fila.consultas).padStart(10), fila.kb.padStart(7), ' ', fila.estado)
}

// 2. Apertura: todos se inscriben en el mismo segundo.
async function apertura(etiqueta, ipDe) {
  await mock.enFila(() => db.exec(`delete from public.inscripciones where partido_id = '${PARTIDO}'`))
  const c0 = consultas, t0 = performance.now()
  const rs = await Promise.all(Array.from({ length: USUARIOS }, (_, n) =>
    pedir({ m: 'POST', url: '/api/inscripciones', body: { partido_id: PARTIDO }, quien: jugadorId(n), ip: ipDe(n) })))
  const total = performance.now() - t0
  const est = (await mock.enFila(() => db.query(`select estado, count(*)::int n, count(distinct player_id)::int d, count(distinct posicion_espera)::int pe, count(posicion_espera)::int cpe from public.inscripciones where partido_id = '${PARTIDO}' group by estado`))).rows
  const porEstado = Object.fromEntries(est.map(e => [e.estado, e]))
  const codigos = {}
  for (const r of rs) codigos[r.status] = (codigos[r.status] ?? 0) + 1
  const ok = rs.filter(r => r.status < 300).map(r => r.ms)
  console.log(`\n2) Apertura · ${etiqueta}: ${USUARIOS} se inscriben a la vez`)
  console.log(`   respuestas: ${JSON.stringify(codigos)} · todo en ${r0(total)} ms · ${consultas - c0} consultas (${((consultas - c0) / USUARIOS).toFixed(1)} por inscripción)`)
  if (ok.length) console.log(`   tiempo por persona: p50 ${r0(pct(ok, 0.5))} ms · p95 ${r0(pct(ok, 0.95))} ms · máx ${r0(Math.max(...ok))} ms`)
  const c = porEstado.confirmado, e = porEstado.espera
  const sinUni = (await mock.enFila(() => db.query(`select count(*)::int n from public.inscripciones i join public.profiles p on p.id = i.player_id where i.partido_id = '${PARTIDO}' and i.estado = 'confirmado' and not p.uniform`))).rows[0].n
  console.log(`   confirmados sin uniforme (deberían ser 0 si hay 14+ con uniforme): ${sinUni}`)
  console.log(`   en la base: ${c?.n ?? 0} confirmados (cupos 14), ${e?.n ?? 0} en espera · duplicados: ${(c ? c.n - c.d : 0) + (e ? e.n - e.d : 0)} · puestos de espera repetidos: ${e ? e.cpe - e.pe : 0}`)
  const errores = rs.filter(r => r.status >= 400 && r.status !== 429).slice(0, 3).map(r => r.status + ' ' + r.texto.slice(0, 120))
  if (errores.length) console.log('   ejemplos de error:', errores)
  return { codigos, confirmados: c?.n ?? 0, espera: e?.n ?? 0 }
}
const ap1 = await apertura('cada uno con su IP', n => `10.2.${n >> 8}.${n & 255}`)
{ // 2b. Con la espera llena, un confirmado se baja: sube el primero y se renumera la espera.
  const conf = (await mock.enFila(() => db.query(`select player_id from public.inscripciones where partido_id = '${PARTIDO}' and estado = 'confirmado' limit 1`))).rows[0]
  const enEspera = (await mock.enFila(() => db.query(`select count(*)::int n from public.inscripciones where partido_id = '${PARTIDO}' and estado = 'espera'`))).rows[0].n
  const c0 = consultas
  const r = await pedir({ m: 'DELETE', url: '/api/inscripciones', body: { partido_id: PARTIDO }, quien: conf.player_id, ip: '10.5.0.1' })
  console.log(`\n2b) Un confirmado se baja con ${enEspera} en espera: ${r.status} en ${r0(r.ms)} ms · ${consultas - c0} consultas a Supabase`)
}
const ap2 = await apertura('todos detrás de la misma IP (wifi o plan de datos compartido)', () => '10.3.0.1')

// 3. Navegación: todos abren la app a la vez (lo que pide el servidor de Vercel).
async function navegar() {
  const secuencia = ['/api/miembro', '/api/club', `/api/equipos?partido_id=${PARTIDO}`, '/api/puntaje', `/api/historial?tam=1&jugador=`, '/api/perfil/temporadas', '/api/goles']
  const c0 = consultas, t0 = performance.now()
  const tiempos = [], codigos = {}
  await Promise.all(Array.from({ length: USUARIOS }, async (_, n) => {
    for (const u of secuencia) {
      const r = await pedir({ url: u.endsWith('=') ? u + jugadorId(n) : u, quien: jugadorId(n), ip: `10.4.${n >> 8}.${n & 255}` })
      tiempos.push(r.ms); codigos[r.status] = (codigos[r.status] ?? 0) + 1
    }
  }))
  const total = performance.now() - t0
  console.log(`\n3) Navegación: ${USUARIOS} abren la app a la vez (${secuencia.length} llamadas al servidor cada uno)`)
  console.log(`   ${tiempos.length} peticiones en ${r0(total)} ms · ${JSON.stringify(codigos)} · p50 ${r0(pct(tiempos, 0.5))} ms · p95 ${r0(pct(tiempos, 0.95))} ms · ${consultas - c0} consultas a Supabase`)
}
await navegar()

fs.writeFileSync(path.join(os.tmpdir(), 'carga-resultado.json'), JSON.stringify({ USUARIOS, LATENCIA, perfil, ap1, ap2 }, null, 2))
const bloqueos = (() => { try { return fs.readFileSync(path.join(os.tmpdir(), 'carga-bloqueos.log'), 'utf8') } catch { return '' } })()
if (bloqueos.trim()) console.log('\nintentos de salir a la red (bloqueados):\n' + bloqueos.slice(0, 500))
process.exit(0)
