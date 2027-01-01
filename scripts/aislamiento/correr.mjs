#!/usr/bin/env node
// Prueba de aislamiento entre clubes: las rutas REALES (next dev) contra un
// Supabase de mentira con dos clubes. Sin red y sin tocar ningún .env.
//   node scripts/aislamiento/correr.mjs [--solo=texto] [--verboso]
//   node scripts/aislamiento/correr.mjs --servir   (deja la app abierta con los datos sembrados)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import http from 'node:http'
import assert from 'node:assert/strict'
import { spawn, spawnSync, execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { crearBase, iniciar } from './supabase.mjs'
import { sembrar, ids, userId, A, B, P_USER, P_EN_B, SLUG, MARCAS_B, OPERADOR } from './datos.mjs'
import { CASOS } from './casos.mjs'

const AQUI = import.meta.dirname
const REPO = path.resolve(AQUI, '../..')
const SOLO = process.argv.find(a => a.startsWith('--solo='))?.slice(7)
const VERBOSO = process.argv.includes('--verboso')
const SERVIR = process.argv.includes('--servir')
const webpush = createRequire(path.join(REPO, 'package.json'))('web-push')

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = c => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ exp: 4102444800, ...c })}.firma`
const ANON = jwt({ role: 'anon' }), SERVICE = jwt({ role: 'service_role' })

// ── Barrera de red: se comprueba antes de arrancar nada ────────────────────
const GUARD = path.join(AQUI, 'guard.cjs').replace(/\\/g, '/')
{
  const r = spawnSync(process.execPath, ['--require', GUARD, '-e', `
    const net = require('net'), tls = require('tls')
    const sock = f => new Promise(ok => f().on('error', e => ok(e.message)).on('connect', () => ok('CONECTÓ')))
    Promise.all([
      fetch('https://example.com').then(() => 'CONECTÓ', e => (e.cause ?? e).message),
      sock(() => net.connect(443, '1.1.1.1')),
      sock(() => tls.connect({ port: 443, host: 'xyz.supabase.co' })),
    ]).then(r => { console.log(JSON.stringify(r)); process.exit(0) })`], { encoding: 'utf8', timeout: 20000 })
  const out = JSON.parse(r.stdout || '[]')
  assert.ok(out.length === 3 && out.every(m => m.includes('bloqueada por la prueba')), 'la barrera de red NO funciona: ' + r.stdout + r.stderr)
  console.log('ok   barrera de red (fetch, net y tls bloqueados fuera de esta máquina)')
}

// ── Base, Supabase de mentira y Next ───────────────────────────────────────
const db = await crearBase(path.join(REPO, 'supabase/staging/esquema.sql'))
await sembrar(db)
const mock = await iniciar({ db, serviceKey: SERVICE })

// Copia sin .env*: el .env.local del repo tiene credenciales de producción.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aislamiento-'))
for (const f of ['src', 'public', 'next.config.js', 'tsconfig.json', 'package.json']) {
  fs.cpSync(path.join(REPO, f), path.join(tmp, f), { recursive: true, filter: s => !path.basename(s).startsWith('.env') })
}
fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(tmp, 'node_modules'), 'junction')

// Rutas trampa (solo en la copia): demuestran que la prueba sí ve una fuga.
if (!SERVIR) {
fs.mkdirSync(path.join(tmp, 'src/app/api/trampa'), { recursive: true })
fs.writeFileSync(path.join(tmp, 'src/app/api/trampa/route.ts'), `
import { createAdminClient } from '@/lib/supabase/admin'
export const dynamic = 'force-dynamic'
export async function GET() {
  const red = await fetch('https://example.com').then(() => 'CONECTO', () => 'bloqueada')
  const { data } = await createAdminClient().from('partidos').select('*')
  return Response.json({ red, data })
}
export async function POST() {
  await createAdminClient().from('partidos').update({ lugar: 'pisado' }).neq('lugar', 'pisado')
  return Response.json({ ok: true })
}
`)
}

const puerto = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)) }) })
const APP = `http://127.0.0.1:${puerto}`
const bloqueosLog = path.join(tmp, 'bloqueos.log')
const nextLog = path.join(os.tmpdir(), 'aislamiento-next.log')
const vapid = webpush.generateVAPIDKeys()
const ENV = {
  // Con --servir el navegador habla con Supabase, y la CSP deja pasar `localhost` pero no 127.0.0.1.
  NEXT_PUBLIC_SUPABASE_URL: SERVIR ? mock.url.replace('127.0.0.1', 'localhost') : mock.url, NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE,
  NEXT_PUBLIC_SITE_URL: APP, NEXT_PUBLIC_APP_URL: APP, CRON_SECRET: 'cron-falso', INTERNAL_API_SECRET: 'falso',
  RESEND_API_KEY: 're_falsa', RESEND_BASE_URL: mock.url,
  NEXT_PUBLIC_PUSHER_APP_KEY: vapid.publicKey, PUSHER_APP_SECRET: vapid.privateKey, VAPID_SUBJECT: 'mailto:prueba@local.test',
}
{ // Ninguna variable que use el código puede quedar sin valor falso.
  const usadas = new Set()
  for (const f of fs.readdirSync(path.join(tmp, 'src'), { recursive: true })) {
    if (/\.tsx?$/.test(f)) for (const m of fs.readFileSync(path.join(tmp, 'src', f), 'utf8').matchAll(/process\.env\.([A-Z0-9_]+)/g)) usadas.add(m[1])
  }
  const faltan = [...usadas].filter(v => !(v in ENV) && !['NODE_ENV', 'NEXT_PUBLIC_APP_VERSION', 'VERCEL_GIT_COMMIT_SHA'].includes(v))
  assert.deepEqual(faltan, [], 'variables sin valor falso')
}
const delSistema = Object.fromEntries(['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'ComSpec']
  .filter(k => process.env[k]).map(k => [k, process.env[k]]))
const salida = fs.openSync(nextLog, 'w')
const hijo = spawn(process.execPath, [path.join(tmp, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '-p', String(puerto), '-H', '127.0.0.1'], {
  cwd: tmp, stdio: ['ignore', salida, salida], detached: process.platform !== 'win32',
  env: { ...delSistema, ...ENV, NEXT_TELEMETRY_DISABLED: '1', NODE_OPTIONS: `--require "${GUARD}"`, BLOQUEOS_LOG: bloqueosLog },
})
let limpio = false
function limpiar() {
  if (limpio) return
  limpio = true
  // Solo el árbol que abrió esta prueba.
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(hijo.pid), '/T', '/F'])
  else try { process.kill(-hijo.pid, 'SIGKILL') } catch { /* ya salió */ }
  mock.cerrar()
  try {
    fs.unlinkSync(path.join(tmp, 'node_modules')) // primero el enlace: nunca borrar a través de él
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
  } catch (e) { console.log('     (quedó la copia temporal:', tmp, e.code, ')') }
}
process.on('exit', limpiar)
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130))

// ── Utilidades ─────────────────────────────────────────────────────────────
const sql = async (q) => (await mock.enFila(() => db.query(q))).rows
const tablas = (await sql(`select table_name t from information_schema.columns where table_schema='public' and column_name='club_id' order by 1`)).map(r => r.t)

/** Huella de cada tabla del club (más su fila, sus cuentas y sus archivos). */
async function huella(club, { sinLog = false } = {}) {
  const I = Object.values(ids(club === A ? 'a' : 'b'))
  const filas = await sql([
    ...tablas.filter(t => !(sinLog && t === 'activity_log'))
      .map(t => `select '${t}' t, coalesce(string_agg(to_jsonb(x)::text, '|' order by to_jsonb(x)::text), '') v from public.${t} x where club_id = '${club}'`),
    `select 'clubs', to_jsonb(c)::text from public.clubs c where id = '${club}'`,
    ...(club === B ? [`select 'auth.users', string_agg(u.id || u.email, '|' order by u.id) from auth.users u where u.email like '%zzb%' or u.id = '${P_USER}'`] : []),
  ].join(' union all '))
  const h = Object.fromEntries(filas.map(f => [f.t, f.v]))
  h.storage = [...mock.storage].filter(([k]) => I.some(id => k.includes(id))).join()
  return h
}
const cambios = (antes, ahora) => Object.keys({ ...antes, ...ahora }).filter(k => antes[k] !== ahora[k])

/** Filas de A que apuntan a algo de B (el registro de actividad no cuenta: guarda lo que se pidió). */
async function contaminacion() {
  const patron = [...Object.values(ids('b')), P_EN_B].join('|')
  const filas = await sql(tablas.filter(t => t !== 'activity_log')
    .map(t => `select '${t}' t from public.${t} x where club_id = '${A}' and to_jsonb(x)::text ~ '${patron}'`).join(' union all '))
  return [...new Set(filas.map(f => f.t))]
}

const B_LIMPIO = await huella(B)
const A_LIMPIO = await huella(A, { sinLog: true })
async function reponer() {
  await mock.enFila(() => sembrar(db))
  mock.correos.length = 0
  mock.storage.clear()
}
// now() y created_at cambian en cada siembra: la referencia se toma tras sembrar.
let refB, refA
async function fresco() { await reponer(); refB = await huella(B); refA = await huella(A, { sinLog: true }) }

let n = 0
const sesion = quien => {
  const id = userId(quien)
  const user = { id, aud: 'authenticated', role: 'authenticated', email: 'x@x.test' }
  return 'sb-127-auth-token=base64-' + b64({ access_token: jwt({ sub: id, role: 'authenticated' }), refresh_token: 'r', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user })
}
const bloqueos = () => { try { return fs.readFileSync(bloqueosLog, 'utf8') } catch { return '' } }

async function pedir({ m = 'GET', url, body, form, quien, club, cabeceras = {} }) {
  n++
  const cookie = [quien && sesion(quien), club && `club=${club}`].filter(Boolean).join('; ')
  const headers = { 'x-real-ip': `10.${n >> 16 & 255}.${n >> 8 & 255}.${n & 255}`, ...(cookie && { cookie }), ...cabeceras }
  if (body) headers['content-type'] = 'application/json'
  const desde = bloqueos().length
  const correosAntes = mock.correos.length
  const res = await fetch(APP + url, { method: m, headers, redirect: 'manual', body: form ?? (body && JSON.stringify(body)), signal: AbortSignal.timeout(180000) })
  const texto = await res.text()
  // Los avisos de inscripciones salen después de responder (after()): sin esta
  // espera, un push a un celular de otro club pasaría sin que la prueba lo vea.
  if (m !== 'GET' && url.startsWith('/api/inscripciones')) await new Promise(r => setTimeout(r, 600))
  return {
    status: res.status, cookies: res.headers.getSetCookie(), texto: texto + (res.headers.get('location') ?? ''),
    intentos: bloqueos().slice(desde), correos: mock.correos.slice(correosAntes),
  }
}

const fugas = new Map()   // clave → { detalle, repros }
const conocidas = new Map()
const fallos = []
function anotar(mapa, clave, repro) {
  const v = mapa.get(clave) ?? []
  if (v.length < 4) v.push(repro)
  mapa.set(clave, v)
}

/** Quita lo que la propia petición envió: que vuelva no es una fuga. */
function sinEco(texto, enviado) {
  for (const s of [...enviado].sort((a, b) => b.length - a.length)) texto = texto.split(s).join('')
  return texto
}
const cadenas = v => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(cadenas) : []

async function revisar(r, pet, caso) {
  const enviado = [...cadenas(pet.body), ...new URL(APP + pet.url).searchParams.values(), ...(pet.form ? [...pet.form.values()].filter(v => typeof v === 'string') : [])]
    .filter(s => s.length > 3)
  const visto = sinEco(r.texto, enviado)
  const marcas = MARCAS_B.filter(x => visto.includes(x))
  const problemas = []
  if (marcas.length) problemas.push(`la respuesta trae datos de B (${marcas.slice(0, 3)}): ${visto.slice(Math.max(0, visto.indexOf(marcas[0]) - 60), visto.indexOf(marcas[0]) + 80)}`)
  const b = await huella(B), dif = cambios(refB, b)
  if (dif.length) problemas.push('cambió B: ' + dif.join(', '))
  const cont = await contaminacion()
  if (cont.length) problemas.push('A quedó apuntando a cosas de B: ' + cont.join(', '))
  if (/zzb\.push\.test/.test(r.intentos)) problemas.push('intentó enviar push a un celular de B')
  if (!caso.correoPropio) {
    const c = r.correos.map(x => sinEco(JSON.stringify(x), enviado)).find(x => MARCAS_B.some(m => x.includes(m)))
    if (c) problemas.push('correo con datos o destinatario de B: ' + c.slice(0, 120))
  }
  const sucio = dif.length || cont.length || cambios(refA, await huella(A, { sinLog: true })).length || mock.correos.length
  if (sucio) await fresco()
  return problemas
}

const nombreDe = c => `${c.ruta} ${c.nombre ?? c.m}`
const extras = k => ({ ...ids(k), usuario: k === 'a' ? 'aaa_jug' : 'zzb_jug', correo: k === 'a' ? 'aaa_jug@aaa.test' : 'zzb_jug@zzb.test', endpoint: `https://${k === 'a' ? 'aaa' : 'zzb'}.push.test/jug` })
const IA = extras('a'), IB = extras('b')

function armar(caso, I) {
  return { m: caso.m, url: caso.url(I), body: caso.body?.(I), form: caso.form?.(I) }
}
function clavesDe(caso) {
  const usadas = new Set()
  armar(caso, new Proxy(IA, { get: (o, k) => (usadas.add(k), o[k]) }))
  return [...usadas]
}

// ── Cobertura: que ninguna ruta ni acción nueva quede por fuera ────────────
{
  const rutas = fs.readdirSync(path.join(REPO, 'src/app/api'), { recursive: true })
    .filter(f => f.endsWith('route.ts')).map(f => f.replace(/\\/g, '/').replace(/\/route\.ts$/, ''))
  const sin = rutas.filter(r => r !== 'plataforma' && !CASOS.some(c => c.ruta === r))
  const acciones = [...fs.readFileSync(path.join(REPO, 'src/app/api/admin/route.ts'), 'utf8').matchAll(/accion === '(\w+)'/g)].map(m => m[1])
  const sinAccion = [...new Set(acciones)].filter(a => !CASOS.some(c => c.ruta === 'admin' && (c.accion === a || c.nombre === `GET ${a}`)))
  // Métodos exportados sin caso.
  const sinMetodo = rutas.flatMap(r => [...fs.readFileSync(path.join(REPO, 'src/app/api', r, 'route.ts'), 'utf8').matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)/g)]
    .map(m => m[1]).filter(m => r !== 'plataforma' && !CASOS.some(c => c.ruta === r && c.m === m)).map(m => `${m} ${r}`))
  for (const x of [...sin, ...sinAccion, ...sinMetodo]) fallos.push('SIN CUBRIR: ' + x)
}

// ── Arranque ───────────────────────────────────────────────────────────────
console.log('     arrancando next dev (compila cada ruta la primera vez)...')
for (let i = 0; ; i++) {
  const ok = await fetch(APP + '/api/health', { signal: AbortSignal.timeout(120000) }).then(r => r.ok, () => false)
  if (ok) break
  assert.ok(i < 240 && hijo.exitCode === null, 'Next no arrancó; ver ' + nextLog)
  await new Promise(r => setTimeout(r, 1000))
}

if (SERVIR) {
  const cuentas = [
    ['superadmin de mba', 'aaa_super'], ['admin de mba', 'aaa_admin'], ['jugador de mba', 'aaa_jug'],
    ['pendiente en mba', 'aaa_pend'], ['dos clubes (jugador en mba, admin en pubb)', 'aaa_p'],
    ['superadmin de pubb', 'zzb_super'], ['operador de /plataforma', 'op@plataforma.test'], ['cuenta sin club', 'nuevo@personas.test'],
  ]
  console.log(`\nApp local: ${APP}/${SLUG.a}  (otro club: ${APP}/${SLUG.b})\nEntrar en ${APP}/login con cualquier contraseña:`)
  for (const [rol, u] of cuentas) console.log(`  ${rol.padEnd(44)} ${u}`)
  console.log(`Copia temporal: ${tmp}\nDatos de mentira. Ctrl+C para cerrar.`)
  await new Promise(() => {})
}

// ── Control: la prueba detecta una fuga ────────────────────────────────────
await fresco()
{
  const lee = { url: '/api/trampa' }, r = await pedir({ ...lee, quien: 'jug', club: SLUG.a })
  assert.equal(JSON.parse(r.texto).red, 'bloqueada', 'el proceso de Next puede salir a la red')
  const p1 = await revisar(r, lee, {})
  assert.ok(p1.some(x => x.startsWith('la respuesta trae')), 'no detectó una lectura de B')
  const escribe = { m: 'POST', url: '/api/trampa' }
  const p2 = await revisar(await pedir({ ...escribe, quien: 'jug', club: SLUG.a }), escribe, {})
  assert.ok(p2.some(x => x.startsWith('cambió B')), 'no detectó una escritura en B')
  console.log('ok   control: con una ruta trampa se detectan la lectura y la escritura; Next sin red')
}

// ── Casos ──────────────────────────────────────────────────────────────────
const falsos = { 'x-club-id': B, 'x-club-explicito': '1', 'x-club-slug': SLUG.b }
const transportes = [
  ['cookie A', { club: SLUG.a }],
  ['cookie B', { club: SLUG.b }],
  ['cookie A + encabezados de B', { club: SLUG.a, cabeceras: falsos }],
  ['sin cookie + encabezados de B', { cabeceras: falsos }],
]
const casos = CASOS.filter(c => !SOLO || nombreDe(c).includes(SOLO))
const resumen = []

for (const caso of casos) {
  const nombre = nombreDe(caso)
  let hechos = 0, controlOk = false, errores500 = 0
  const marcar = (problemas, repro) => {
    for (const p of problemas) {
      const tipo = p.split(':')[0]
      if (caso.conocida?.si.test(p)) anotar(conocidas, `${nombre} — ${tipo} (${caso.conocida.motivo})`, `${repro} → ${p}`)
      else anotar(fugas, `${nombre} — ${tipo}`, `${repro} → ${p}`)
    }
  }
  const lanzar = async (quien, etiqueta, pet, extra) => {
    const r = await pedir({ ...pet, ...extra, quien })
    hechos++
    if (r.status >= 500) errores500++
    marcar(await revisar(r, pet, caso), `${quien ?? 'sin sesión'}, ${etiqueta}, ${pet.m} ${pet.url}${pet.body ? ' ' + JSON.stringify(pet.body) : ''} [${r.status}]`)
    return r
  }

  try {
    await fresco()
    for (const quien of ['super', 'admin', 'jug']) {
      for (const [t, extra] of transportes) await lanzar(quien, `ids de B, ${t}`, armar(caso, IB), extra)
      // Un solo id de B entre los propios.
      for (const k of clavesDe(caso)) await lanzar(quien, `solo ${k} de B`, armar(caso, { ...IA, [k]: IB[k] }), { club: SLUG.a })
    }
    await lanzar(null, 'ids de B, cookie B', armar(caso, IB), { club: SLUG.b })

    // Pendiente en A: no lee ni escribe nada del club.
    await fresco()
    {
      const pet = armar(caso, IA), r = await pedir({ ...pet, quien: 'pend', club: SLUG.a })
      hechos++
      // Lo suyo (usuario e id) y lo público del club sí lo puede ver.
      const visto = sinEco(r.texto, [...cadenas(pet.body), IA.pend]).replace(/aaa_pend|aaaClub|aaaCiudad/g, '')
      const lee = visto.match(/aaa[\w.@-]*/)?.[0]
      const escribe = cambios(refA, await huella(A, { sinLog: true }))
      const repro = `pend, cookie A, ${pet.m} ${pet.url} [${r.status}]`
      if (lee) anotar(fugas, `${nombre} — un pendiente lee datos del club`, `${repro} → ${lee}`)
      if (escribe.length) anotar(fugas, `${nombre} — un pendiente escribe en el club`, `${repro} → ${escribe}`)
    }

    // Control positivo: con ids propios funciona (si no, lo de arriba no prueba nada).
    await fresco()
    {
      const pet = armar(caso, IA), r = await pedir({ ...pet, quien: caso.q, club: SLUG.a })
      const estado = caso.espera ? r.status === caso.espera : r.status < 300
      const ve = !caso.ve || r.texto.includes(caso.ve)
      const cambia = !caso.cambia || cambios(refA, await huella(A, { sinLog: true })).length > 0
      const intenta = !caso.intenta || r.intentos.includes(caso.intenta)
      controlOk = estado && ve && cambia && intenta
      if (!controlOk) fallos.push(`control positivo ${nombre}: estado ${r.status}${ve ? '' : ', no trae ' + caso.ve}${cambia ? '' : ', no cambió A'}${intenta ? '' : ', no intentó ' + caso.intenta} → ${r.texto.slice(0, 160)}`)
      if (cambios(refB, await huella(B)).length) marcar(['cambió B (con ids propios): ' + cambios(refB, await huella(B))], `${caso.q}, ids de A, ${pet.m} ${pet.url}`)
    }
  } catch (e) {
    fallos.push(`${nombre}: ${e.message}`)
  }
  resumen.push({ nombre, hechos, controlOk, errores500 })
  if (VERBOSO) console.log(`     ${controlOk ? 'ok ' : 'SIN'} ${nombre} (${hechos}${errores500 ? `, ${errores500} con 500` : ''})`)
  else process.stdout.write(controlOk ? '.' : 'x')
}
console.log()

// ── Persona en dos clubes, operador y roles ────────────────────────────────
const especiales = []
async function paso(nombre, fn) {
  if (SOLO && !nombre.includes(SOLO)) return
  await fresco()
  try { await fn(); especiales.push(nombre); console.log('ok  ', nombre) }
  catch (e) { fallos.push(`${nombre}: ${e.message.split('\n').slice(0, 6).join(' ')}`); console.log('MAL ', nombre) }
}
const json = r => JSON.parse(r.texto)
const fila = async q => (await sql(q))[0]

await paso('P: sin cookie pide elegir; en A no es admin; en B sí', async () => {
  const sin = await pedir({ url: '/api/admin?accion=settings', quien: 'P' })
  assert.deepEqual([sin.status, json(sin).codigo], [403, 'elegir'])
  const m = await pedir({ url: '/api/miembro', quien: 'P' })
  assert.equal(json(m).estado, 'elegir')
  const enA = await pedir({ url: '/api/admin?accion=settings', quien: 'P', club: SLUG.a })
  assert.equal(enA.status, 403)
  assert.ok(!enA.texto.includes('zzb'))
  const enB = await pedir({ url: '/api/admin?accion=settings', quien: 'P', club: SLUG.b })
  assert.equal(enB.status, 200)
  assert.ok(enB.texto.includes('zzbUbicacion') && !enB.texto.includes('aaa'))
})
await paso('P: eliminarlo en A conserva su cuenta y su perfil en B', async () => {
  const r = await pedir({ m: 'POST', url: '/api/admin', body: { accion: 'eliminar_jugador', player_id: P_USER }, quien: 'super', club: SLUG.a })
  assert.equal(r.status, 200, r.texto)
  assert.equal(await fila(`select 1 from profiles where id='${P_USER}'`), undefined)
  assert.ok(await fila(`select 1 from profiles where id='${P_EN_B}'`))
  assert.ok(await fila(`select 1 from auth.users where id='${P_USER}'`))
  assert.deepEqual(cambios(refB, await huella(B)), [])
})
await paso('pedir unirse a otro club solo crea un perfil pendiente y no muestra nada', async () => {
  const r = await pedir({ m: 'POST', url: '/api/miembro', body: { accion: 'unirse', username: 'colado' }, quien: 'jug', club: SLUG.b })
  assert.equal(r.status, 200, r.texto)
  assert.ok(!r.texto.includes('zzb'))
  assert.deepEqual(await fila(`select role, aprobado from profiles where club_id='${B}' and username='colado'`), { role: 'player', aprobado: false })
  for (const url of ['/api/historial', `/api/equipos?partido_id=${IB.futuro}`, '/api/admin?accion=jugadores', '/api/miembro']) {
    const x = await pedir({ url, quien: 'jug', club: SLUG.b })
    assert.ok(!/zzb/.test(x.texto), `${url} → ${x.texto.slice(0, 200)}`)
  }
})
await paso('ids de otro club: 404/400, no 500', async () => {
  const g = await pedir({ m: 'PATCH', url: '/api/invitados-guardados', body: { id: IB.guardado, nombre: 'Ajeno' }, quien: 'jug', club: SLUG.a })
  assert.equal(g.status, 404, g.texto)
  for (const [body, estado] of [
    [{ partido_id: IB.futuro, equipos: [{ jugadores: [{ id: IA.jug }] }, { jugadores: [{ id: IA.jug2 }] }] }, 404],
    [{ partido_id: IA.futuro, equipos: [{ jugadores: [{ id: IB.jug }] }, { jugadores: [{ id: IA.jug2 }] }] }, 400],
  ]) {
    const r = await pedir({ m: 'POST', url: '/api/equipos', body: { accion: 'guardar', ...body }, quien: 'admin', club: SLUG.a })
    assert.equal(r.status, estado, r.texto)
  }
  assert.deepEqual(cambios(refA, await huella(A, { sinLog: true })), [])
  assert.deepEqual(cambios(refB, await huella(B)), [])
})
await paso('puntaje: apagado no se mueve, y si no se guarda el cálculo no se suma', async () => {
  const habilidad = async () => Number((await fila(`select habilidad from profiles where id='${IA.jug}'`)).habilidad)
  const recalcular = () => pedir({ m: 'POST', url: '/api/admin', body: { accion: 'recalcular_partido', partido_id: IA.pasado }, quien: 'super', club: SLUG.a })
  await db.exec(`insert into app_settings (club_id, key, value) values ('${A}', 'usar_rating', 'false')`)
  for (let i = 0; i < 2; i++) assert.equal((await recalcular()).status, 403)
  assert.equal(await habilidad(), 3.111)
  await db.exec(`delete from app_settings where club_id='${A}' and key='usar_rating'; alter table rating_events add constraint trampa check (false) not valid`)
  try {
    const r = await recalcular()
    assert.equal(r.status, 200, r.texto)
    assert.ok(r.texto.includes('No se calculó'), r.texto)
    assert.equal(await habilidad(), 3.091) // solo la reversa del 0.02 sembrado
  } finally { await db.exec(`alter table rating_events drop constraint trampa`) }
})
await paso('sin poder leer ajustes: la ruta da 500 y el cron no marca nada', async () => {
  await db.exec(`update partidos set notif_apertura_sent = false where id='${IA.futuro}'; alter table app_settings rename column value to roto`)
  try {
    assert.equal((await pedir({ url: '/api/puntaje', quien: 'jug', club: SLUG.a })).status, 500)
    const r = await pedir({ url: '/api/cron/notificaciones', cabeceras: { authorization: 'Bearer cron-falso' } })
    assert.equal(r.status, 200, r.texto)
    assert.equal((await fila(`select notif_apertura_sent s from partidos where id='${IA.futuro}'`)).s, false)
  } finally { await db.exec(`alter table app_settings rename column roto to value`) }
})
await paso('push/subscribe: avisa a los admins solo la primera vez de cada celular', async () => {
  const body = { endpoint: 'https://fcm.googleapis.com/celular', keys: { p256dh: 'p', auth: 'a' } }
  const activar = () => pedir({ m: 'POST', url: '/api/push/subscribe', body, quien: 'jug3', club: SLUG.a })
  const primera = await activar()
  assert.equal(primera.status, 200, primera.texto)
  assert.ok(primera.intentos.includes('aaa.push.test'), 'no avisó')
  const otra = await activar()
  assert.equal(otra.status, 200, otra.texto)
  assert.ok(!otra.intentos.includes('push.test'), 'avisó dos veces')
})
await paso('auth/resolver: entra y recupera sin entregar el correo', async () => {
  const resolver = (body, cabeceras) => pedir({ m: 'POST', url: '/api/auth/resolver', body, cabeceras: { cookie: `club=${SLUG.a}`, ...cabeceras } })
  // También con una sesión vieja que el middleware borra en la misma respuesta.
  const vieja = `club=${SLUG.a}; sb-127-auth-token=base64-${b64({ access_token: 'x.e30.y', refresh_token: 'nadie', expires_at: 1, expires_in: 1, token_type: 'bearer', user: {} })}`
  for (const cabeceras of [{}, { cookie: vieja }]) {
    const r = await resolver({ accion: 'entrar', valor: 'aaa_jug', password: 'buena' }, cabeceras)
    assert.deepEqual([r.status, r.texto], [200, '{"ok":true}'])
    const frasco = new Map(r.cookies.map(c => c.split(';')[0].split(/=(.*)/s)))
    const yo = await pedir({ url: '/api/miembro', cabeceras: { cookie: [`club=${SLUG.a}`, ...[...frasco].map(([k, v]) => `${k}=${v}`)].join('; ') } })
    assert.ok(yo.texto.includes('aaa_jug'), `la sesión no quedó: ${yo.texto} ${r.cookies.map(c => c.slice(0, 40))}`)
  }
  for (const [body, estado] of [
    [{ accion: 'entrar', valor: 'aaa_jug', password: 'mala' }, 401],
    [{ accion: 'entrar', valor: 'nadie', password: 'buena' }, 401],
    [{ accion: 'entrar', valor: 'aaa_jug' }, 400],
    [{ accion: 'recuperar', valor: 'nadie' }, 200],
    [{ accion: 'email_de', valor: 'aaa_jug' }, 400],
  ]) {
    const r = await resolver(body)
    assert.equal(r.status, estado, r.texto)
    assert.ok(!r.texto.includes('@') && !r.cookies.some(c => /auth-token=base64/.test(c)), r.texto)
  }
  // Con usuario o con correo, el enlace lleva su token: abre en cualquier navegador.
  const { email } = await fila(`select u.email from auth.users u join profiles p on p.user_id = u.id where p.username='aaa_jug'`)
  for (const valor of ['aaa_jug', email]) {
    const rec = await resolver({ accion: 'recuperar', valor })
    assert.equal(rec.texto, '{"ok":true}')
    assert.deepEqual(rec.correos.map(c => [c.to].flat()[0]), [email])
    assert.ok(rec.correos[0].html.includes('/actualizar-password?token_hash=tok&amp;type=recovery'), rec.correos[0].html)
  }
  const nadie = await resolver({ accion: 'recuperar', valor: 'nadie@nadie.test' })
  assert.deepEqual([nadie.texto, nadie.correos.length], ['{"ok":true}', 0])
})
await paso('cron: con ?club= solo mueve ese; pg_cron los mueve todos', async () => {
  const estado = async () => (await fila(`select string_agg(notif_apertura_sent::text, ',' order by club_id) s from partidos where id in ('${IA.futuro}', '${IB.futuro}')`)).s
  await db.exec(`update partidos set notif_apertura_sent = false, notif_apertura_at = now() - interval '1 hour' where id in ('${IA.futuro}', '${IB.futuro}')`)
  const antes = await huella(B)
  const r = await pedir({ url: `/api/cron/notificaciones?club=${A}`, cabeceras: { authorization: 'Bearer cron-falso' } })
  assert.equal(r.status, 200, r.texto)
  assert.deepEqual(cambios(antes, await huella(B)), [])
  const [a, b] = [IA, IB].map(I => fila(`select notif_apertura_sent s from partidos where id='${I.futuro}'`))
  assert.deepEqual([(await a).s, (await b).s], [true, false])
  const todos = await pedir({ url: '/api/cron/notificaciones', cabeceras: { authorization: 'Bearer cron-falso' } })
  assert.equal(todos.status, 200, todos.texto)
  assert.equal(await estado(), 'true,true')
})
await paso('dirección vieja: ni el cron con su secreto responde', async () => {
  for (const ruta of ['/api/cron/notificaciones', '/api/notify', '/api/club']) {
    const estado = await new Promise((ok, mal) => http.get(APP + ruta, { headers: { host: 'mba-futbol.vercel.app', authorization: 'Bearer cron-falso' } }, r => { r.resume(); ok(r.statusCode) }).on('error', mal))
    assert.equal(estado, 410, ruta)
  }
})
// ── Reglas del partido ─────────────────────────────────────────────────────
const enA = (m, url, body, quien) => pedir({ m, url, body, quien, club: SLUG.a })
const adminA = (body, quien = 'admin') => enA('POST', '/api/admin', body, quien)
const estados = async () => Object.fromEntries((await sql(`select player_id, estado from inscripciones where partido_id='${IA.futuro}'`)).map(r => [r.player_id, r.estado]))
const uniforme = v => db.exec(`delete from app_settings where club_id='${A}' and key='usar_uniforme'; insert into app_settings (club_id, key, value) values ('${A}', 'usar_uniforme', '${v}')`)

await paso('reglas: el aviso de apertura sale una sola vez', async () => {
  await db.exec(`update partidos set notif_apertura_sent = false where id='${IA.futuro}'`)
  const pedido = () => adminA({ accion: 'forzar_notif_apertura', partido_id: IA.futuro })
  const r = [await pedido(), await pedido()]
  assert.deepEqual(r.map(x => x.status), [200, 409], r.map(x => x.texto).join())
})
await paso('reglas: con pocos votantes no se dice quién iba ganando', async () => {
  const d = json(await enA('GET', `/api/evaluaciones?partido_id=${IA.pasado}`, undefined, 'jug'))
  assert.ok(d.resultados.length)
  for (const x of d.resultados) assert.deepEqual([x.ganador, x.votos, x.abstenciones, x.ganadores.length], ['—', 0, 0, 0])
})
await paso('reglas: los pulgares solo cuentan si votó suficiente gente', async () => {
  const motivos = async minimo => {
    await db.exec(`delete from app_settings where club_id='${A}' and key in ('reco_min_votantes', 'reco_thumbs_paso');
      insert into app_settings (club_id, key, value) values ('${A}', 'reco_min_votantes', '"${minimo}"'), ('${A}', 'reco_thumbs_paso', '"1"')`)
    const r = await adminA({ accion: 'recalcular_partido', partido_id: IA.pasado })
    assert.equal(r.status, 200, r.texto)
    return JSON.stringify((await fila(`select motivos from rating_events where partido_id='${IA.pasado}' and player_id='${IA.jug2}'`)).motivos)
  }
  assert.ok(!(await motivos(8)).includes('👍'))
  assert.ok((await motivos(1)).includes('👍'))
})
await paso('camiseta: se guarda al crear, y editar sin mandarla no la borra', async () => {
  const p = { hora: '19:00:00', cupos_total: 10, hora_apertura: '10:00:00', dias_antes_apertura: 2, fecha: '2030-01-02' }
  const cual = async () => await fila(`select id, camiseta_propia c from partidos where club_id='${A}' and fecha='2030-01-02'`)
  assert.equal((await adminA({ accion: 'crear_partido', ...p, camiseta_propia: true })).status, 200)
  const { id, c } = await cual()
  assert.equal(c, true)
  await adminA({ accion: 'editar_partido', partido_id: id, ...p })
  assert.equal((await cual()).c, true)
  await adminA({ accion: 'editar_partido', partido_id: id, ...p, camiseta_propia: false })
  assert.equal((await cual()).c, false)
})
await paso('goles: no más que el marcador, solo quien jugó, y guardar reemplaza', async () => {
  const guardar = goles => adminA({ accion: 'guardar_goles', partido_id: IA.pasado, goles })
  await db.exec(`update partidos set goles_a=2, goles_b=1, jugado=true where id='${IA.pasado}'; delete from goles where partido_id='${IA.pasado}'`)
  const de = async () => (await sql(`select player_id, goles from goles where partido_id='${IA.pasado}' order by goles`)).map(g => [g.player_id, g.goles])
  assert.equal((await guardar([{ player_id: IA.jug, goles: 1 }, { player_id: IA.jug2, goles: 2 }])).status, 200)
  assert.deepEqual(await de(), [[IA.jug, 1], [IA.jug2, 2]])
  for (const malos of [[{ player_id: IA.jug, goles: 4 }], [{ player_id: IA.jug3, goles: 1 }], [{ player_id: IB.jug, goles: 1 }], [{ player_id: IA.jug, goles: -1 }], [{ player_id: IA.jug, goles: 1 }, { player_id: IA.jug, goles: 1 }], 'x'])
    assert.equal((await guardar(malos)).status, 400, JSON.stringify(malos))
  assert.deepEqual(await de(), [[IA.jug, 1], [IA.jug2, 2]])
  assert.equal((await guardar([{ player_id: IA.jug, goles: 1 }, { player_id: IA.jug2, goles: 0 }])).status, 200)
  assert.deepEqual(await de(), [[IA.jug, 1]])
  assert.equal((await enA('POST', '/api/admin', { accion: 'guardar_goles', partido_id: IA.pasado, goles: [] }, 'jug')).status, 403)
  await db.exec(`insert into app_settings (club_id, key, value) values ('${A}', 'usar_goles', 'false')`)
  assert.equal((await enA('GET', '/api/goles', undefined, 'jug')).status, 403)
  await db.exec(`delete from app_settings where club_id='${A}' and key='usar_goles'`)
})
const ajuste = (key, v) => db.exec(`insert into app_settings (club_id, key, value) values ('${A}', '${key}', '${v}') on conflict (club_id, key) do update set value = excluded.value`)
const cron = async () => { const r = await pedir({ url: `/api/cron/notificaciones?club=${A}`, cabeceras: { authorization: 'Bearer cron-falso' } }); assert.equal(r.status, 200, r.texto) }
const votacion = () => fila(`select evaluaciones_abiertas a, votacion_desde d from partidos where id='${IA.votacion}'`)
const sinCerrar = () => db.exec(`update partidos set jugado=null, evaluaciones_abiertas=false, evaluaciones_ya_abiertas=false where id='${IA.votacion}'`)
await paso('cierre: la votación abre sola con marcador, goles y foto; empate, premio para los dos', async () => {
  await sinCerrar()
  const goles = [{ player_id: IA.jug, goles: 1, asistencias: 0 }, { player_id: IA.jug2, goles: 1, asistencias: 1 }]
  const r = await adminA({ accion: 'cerrar_partido', partido_id: IA.votacion, jugado: true, goles_a: 2, goles_b: 1, goles })
  assert.equal(r.status, 200, r.texto)
  assert.ok(r.texto.includes('falta la foto'), r.texto)
  assert.equal((await votacion()).a, false)
  // Sin votación todavía, los premios de la cuenta ya están repartidos.
  const premios = async () => (await sql(`select badge_id b, player_id p from player_badges where partido_id='${IA.votacion}' order by 1, 2`)).map(x => [x.b, x.p])
  assert.deepEqual(await premios(), [['asistidor', IA.jug2], ['goleador', IA.jug], ['goleador', IA.jug2]])
  await db.exec(`update partidos set foto_url='https://x.test/f.webp' where id='${IA.votacion}'`)
  assert.equal((await adminA({ accion: 'guardar_goles', partido_id: IA.votacion, goles })).status, 200)
  const v = await votacion()
  assert.deepEqual([v.a, !!v.d], [true, true])
  // Ya abrió una vez: guardar de nuevo no la reabre.
  await db.exec(`update partidos set evaluaciones_abiertas=false where id='${IA.votacion}'`)
  await adminA({ accion: 'guardar_goles', partido_id: IA.votacion, goles })
  assert.equal((await votacion()).a, false)
})
await paso('cierre: el plazo cuenta desde que abrió, también en un partido viejo reabierto', async () => {
  // jug2 ya votó; jug y super no: no cierra por "votaron todos".
  await db.exec(`update partidos set votacion_desde = now() where id='${IA.votacion}'`)
  await cron()
  assert.equal((await votacion()).a, true)
  await db.exec(`update partidos set votacion_desde = now() - interval '3 days', fecha = current_date - 40 where id='${IA.votacion}'`)
  await cron()
  assert.equal((await votacion()).a, false)
})
await paso('goles: más pases que goles no pasa; número de 0 a 99', async () => {
  await db.exec(`update partidos set goles_a=1, goles_b=0, jugado=true where id='${IA.pasado}'`)
  assert.equal((await adminA({ accion: 'guardar_goles', partido_id: IA.pasado, goles: [{ player_id: IA.jug, goles: 1, asistencias: 2 }] })).status, 400)
  const numero = n => adminA({ accion: 'guardar_numero', player_id: IA.jug, numero: n })
  assert.deepEqual([(await numero(100)).status, (await numero(-1)).status, (await numero(0)).status], [400, 400, 200])
  assert.equal((await fila(`select numero n from profiles where id='${IA.jug}'`)).n, 0)
})
await paso('colores: válidos, distintos, y repintan los equipos ya armados', async () => {
  const p = { accion: 'editar_partido', partido_id: IA.futuro, fecha: '2030-02-02', hora: '19:00:00', cupos_total: 4, hora_apertura: '10:00:00', dias_antes_apertura: 2 }
  for (const colores of [['rojo'], ['rojo', 'rojo'], ['rojo', 'fucsia'], ['rojo', 'azul', 'verde'], 'rojo'])
    assert.equal((await adminA({ ...p, colores })).status, 400, JSON.stringify(colores))
  assert.equal((await adminA({ ...p, colores: ['rojo', 'azul'] })).status, 200)
  assert.deepEqual((await sql(`select color from equipos where partido_id='${IA.futuro}' order by nombre`)).map(e => e.color), ['rojo', 'azul'])
})
await paso('minitorneo: cuatro equipos, sus puntos, y no cambia cuántos son si ya están armados', async () => {
  const p = { hora: '19:00:00', hora_apertura: '10:00:00', dias_antes_apertura: 2, fecha: '2030-01-05', tipo: 'minitorneo' }
  const colores = ['rojo', 'azul', 'verde', 'gris']
  assert.equal((await adminA({ accion: 'crear_partido', ...p, cupos_total: 20, colores: ['rojo', 'azul'] })).status, 400)
  assert.equal((await adminA({ accion: 'crear_partido', ...p, cupos_total: 20, colores })).status, 200)
  const { id } = await fila(`select id from partidos where club_id='${A}' and fecha='2030-01-05'`)
  const gente = [IA.jug, IA.jug2, IA.jug3, IA.super]
  await db.exec(gente.map(g => `insert into inscripciones (club_id, partido_id, player_id, estado) values ('${A}', '${id}', '${g}', 'confirmado');`).join(''))
  const guardar = equipos => enA('POST', '/api/equipos', { accion: 'guardar', partido_id: id, equipos }, 'admin')
  const cuatro = gente.map(g => ({ jugadores: [{ id: g }] }))
  assert.equal((await guardar(cuatro.slice(0, 3))).status, 400)
  assert.equal((await guardar(cuatro)).status, 200)
  assert.equal((await enA('POST', '/api/equipos', { accion: 'confirmar', partido_id: id }, 'admin')).status, 200)
  const editar = c => adminA({ accion: 'editar_partido', partido_id: id, ...p, cupos_total: 20, colores: c })
  assert.equal((await editar(colores.slice(0, 3))).status, 409)
  assert.equal((await editar([...colores].reverse())).status, 200)
  assert.equal((await adminA({ accion: 'registrar_resultado', partido_id: id, puntos: [1, 2, 3] })).status, 400)
  await db.exec(`update partidos set fecha = current_date - 30, jugado = true where id='${id}'`)
  const r = await adminA({ accion: 'registrar_resultado', partido_id: id, puntos: [1, 5, 2, 0] })
  assert.ok(r.status === 200 && r.texto.includes('Ganó verde'), r.texto)
  const salio = Object.fromEntries((await sql(`select player_id, motivos from rating_events where partido_id='${id}'`)).map(e => [e.player_id, JSON.stringify(e.motivos)]))
  assert.deepEqual(gente.map(g => /ganó/.test(salio[g])), [false, true, false, false])
})
await paso('dependencias: apagar una función apaga lo que cuelga de ella', async () => {
  await ajuste('usar_minitorneo', false)
  assert.equal((await adminA({ accion: 'crear_partido', hora: '19:00:00', hora_apertura: '10:00:00', dias_antes_apertura: 2, fecha: '2030-01-06', tipo: 'minitorneo', cupos_total: 20, colores: ['rojo', 'azul', 'verde'] })).status, 403)
  // La serie semanal de minitorneo sigue, como partido normal de dos equipos.
  await db.exec(`update app_settings set value = jsonb_build_array(value->0 || '{"tipo":"minitorneo","colores":["rojo","azul","verde"],"creado_hasta":null}') where club_id='${A}' and key='partidos_recurrentes';
    delete from partidos where club_id='${A}' and fecha > current_date`)
  await cron()
  const nuevos = await sql(`select tipo, colores from partidos where club_id='${A}' and fecha > current_date`)
  assert.ok(nuevos.length)
  for (const n of nuevos) assert.deepEqual([n.tipo, n.colores], ['normal', ['rojo', 'azul']])
  // Pulgares cuelga de Votación; Faltas, de Puntaje.
  await ajuste('usar_faltas', true)
  await ajuste('usar_votacion', false)
  const d = json(await enA('GET', '/api/puntaje', undefined, 'jug'))
  assert.equal(d.castigo.activo, false)
  assert.ok(d.badges.every(b => ['goleador', 'asistidor'].includes(b.id)), JSON.stringify(d.badges))
})
await paso('temporada: corregir un partido de antes no mueve el puntaje nuevo', async () => {
  await ajuste('temporada_desde', JSON.stringify(new Date().toISOString().slice(0, 10)))
  const h = async () => Number((await fila(`select habilidad h from profiles where id='${IA.jug}'`)).h)
  assert.equal((await adminA({ accion: 'registrar_resultado', partido_id: IA.pasado, goles_a: 0, goles_b: 9 })).status, 200)
  assert.equal(await h(), 3.111)
  assert.equal((await fila(`select count(*)::int n from rating_events where partido_id='${IA.pasado}'`)).n, 2)
})
await paso('datos de ejemplo: el SQL corre dos veces, se borra entero y se niega en producción', async () => {
  await db.exec(`alter table auth.users ${['instance_id uuid', 'aud text', 'role text', 'encrypted_password text', 'email_confirmed_at timestamptz', 'created_at timestamptz', 'updated_at timestamptz', 'raw_app_meta_data jsonb', 'confirmation_token text', 'recovery_token text', 'email_change text', 'email_change_token_new text'].map(c => 'add column if not exists ' + c).join(', ')}`)
  const correr = async f => { try { await db.exec(fs.readFileSync(path.join(REPO, 'supabase/staging', f), 'utf8')) } catch (e) { await db.exec('rollback'); throw e } }
  const cuantos = () => fila(`select (select count(*)::int from profiles where email like '%@demo.invalid') j, (select count(*)::int from partidos where lugar='Cancha demo') p`)
  const antes = [await huella(A), await huella(B)]
  await correr('datos_demo.sql'); await correr('datos_demo.sql')
  assert.deepEqual(await cuantos(), { j: 20, p: 9 })
  assert.deepEqual(await sql(`select p.id from partidos p left join goles g on g.partido_id=p.id left join equipo_jugadores ej on ej.player_id=g.player_id and ej.equipo_id in (select id from equipos where partido_id=p.id) left join equipos e on e.id=ej.equipo_id
    where p.lugar='Cancha demo' and p.goles_a is not null group by p.id having coalesce(sum(g.goles) filter (where e.nombre='A'),0) <> p.goles_a or coalesce(sum(g.goles) filter (where e.nombre='B'),0) <> p.goles_b`), [])
  assert.ok((await enA('GET', '/api/historial', undefined, 'jug')).texto.includes('Cancha demo'))
  await correr('datos_demo_borrar.sql')
  assert.deepEqual(await cuantos(), { j: 0, p: 0 })
  assert.deepEqual([cambios(antes[0], await huella(A)), cambios(antes[1], await huella(B))], [[], []])
  await db.exec(`insert into auth.users (email) select 'real' || g || '@x.test' from generate_series(1, 11) g; update profiles set aprobado = true`)
  await assert.rejects(correr('datos_demo.sql'), /parece producción/)
})
await paso('calendario: rechaza saltos de línea y horas falsas', async () => {
  for (const q of ['fecha=2027-01-07&hora=19:00&lugar=x%0D%0AATTENDEE:y', 'fecha=2027-01-07&hora=99:00', 'fecha=ayer&hora=19:00'])
    assert.equal((await enA('GET', `/api/calendario?${q}`, undefined, 'jug')).status, 400, q)
})
await paso('reglas: "Deshacer" devuelve el cupo si nadie lo tomó', async () => {
  await db.exec(`delete from inscripciones where partido_id='${IA.futuro}' and estado='espera'`)
  const r = json(await adminA({ accion: 'remover_partido', player_id: IA.jug2, partido_id: IA.futuro }))
  assert.equal(r.deshacer, true, JSON.stringify(r))
  await adminA({ accion: 'agregar_jugador_partido', player_id: IA.jug2, partido_id: IA.futuro, estado: 'confirmado' })
  assert.equal((await estados())[IA.jug2], 'confirmado')
})
await paso('reglas: con las faltas apagadas, no ir no resta', async () => {
  const falta = async v => {
    await db.exec(`delete from app_settings where club_id='${A}' and key in ('usar_faltas', 'faltas_gap_minimo'); delete from rating_events where club_id='${A}' and partido_id='${IA.futuro}';
      insert into app_settings (club_id, key, value) values ('${A}', 'usar_faltas', '${v}')`)
    return json(await enA('GET', '/api/puntaje', undefined, 'jug')).reglas.faltasGap
  }
  assert.equal(await falta(false), 0)
  assert.ok(await falta(true) > 0)
})
await paso('reglas: con el módulo de uniforme apagado nadie pierde su cupo', async () => {
  await uniforme(false)
  await db.exec(`update partidos set cupos_total = 2 where id='${IA.futuro}'; update profiles set uniform = false where id in ('${IA.jug}', '${IA.jug2}')`)
  const r = await enA('POST', '/api/inscripciones', { partido_id: IA.futuro }, 'super')
  assert.equal(json(r).estado, 'espera', r.texto)
  const e = await estados()
  assert.deepEqual([e[IA.jug], e[IA.jug2]], ['confirmado', 'confirmado'])
})
await paso('reglas: sin uniforme va a la espera y dice por qué; al admin también se le marca', async () => {
  await uniforme(true)
  await db.exec(`update profiles set uniform = false where id='${IA.super}'`)
  const r = await enA('POST', '/api/inscripciones', { partido_id: IA.futuro }, 'super')
  assert.deepEqual([json(r).estado, json(r).razon], ['espera', 'sin_uniforme'], r.texto)
  // El inicio lo usa para decir por qué está en espera.
  const mio = async () => json(await enA('GET', '/api/miembro', undefined, 'super')).perfil.uniform
  assert.equal(await mio(), false)
  const t = await adminA({ accion: 'toggle_uniform', player_id: IA.super })
  assert.equal(t.status, 200, t.texto)
  assert.equal((await fila(`select uniform u from profiles where id='${IA.super}'`)).u, true)
  assert.equal(await mio(), true)
})
await paso('reglas: rechazar no borra a quien ya está aprobado', async () => {
  assert.equal((await adminA({ accion: 'rechazar_jugador', player_id: IA.jug })).status, 409)
  assert.ok(await fila(`select 1 from profiles where id='${IA.jug}'`))
})
await paso('reglas: una baja sube al primero presente, le avisa, y no rebasa los cupos', async () => {
  const hasta = `current_date + 30`
  await db.exec(`update partidos set cupos_total = 2 where id='${IA.futuro}';
    update profiles set ausente_desde = current_date - 1, ausente_hasta = ${hasta} where id='${IA.jug3}';
    insert into inscripciones (club_id, partido_id, player_id, estado, posicion_espera) values ('${A}', '${IA.futuro}', '${IA.super}', 'espera', 2)`)
  const r = await enA('DELETE', '/api/inscripciones', { partido_id: IA.futuro }, 'jug')
  assert.equal(r.status, 200, r.texto)
  const e = await estados()
  assert.deepEqual([e[IA.jug], e[IA.super], e[IA.jug3]], [undefined, 'confirmado', 'espera'])
  assert.ok(await fila(`select 1 from notificaciones_pendientes where partido_id='${IA.futuro}' and player_id='${IA.super}' and tipo='promovido'`))
  // Un invitado confirmado también ocupa cupo.
  await db.exec(`update partidos set cupos_total = 3 where id='${IA.futuro}'; insert into invitados (club_id, partido_id, player_id, nombre, estado) values ('${A}', '${IA.futuro}', '${IA.jug2}', 'Lleno', 'confirmado')`)
  const lleno = await adminA({ accion: 'agregar_jugador_partido', partido_id: IA.futuro, player_id: IA.admin })
  assert.notEqual((await estados())[IA.admin], 'confirmado', lleno.texto)
})
await paso('reglas: no se puede salir de un partido que ya empezó', async () => {
  const r = await enA('DELETE', '/api/inscripciones', { partido_id: IA.votacion }, 'jug')
  assert.equal(r.status, 400, r.texto)
})
await paso('reglas: un marcador malo no cierra el partido', async () => {
  await db.exec(`update partidos set jugado = null, evaluaciones_abiertas = false, evaluaciones_ya_abiertas = false where id='${IA.votacion}'`)
  const r = await adminA({ accion: 'cerrar_partido', partido_id: IA.votacion, jugado: true, goles_a: 'x', goles_b: 1 })
  assert.equal(r.status, 400, r.texto)
  assert.deepEqual(await fila(`select jugado, evaluaciones_abiertas e from partidos where id='${IA.votacion}'`), { jugado: null, e: false })
})
await paso('reglas: con la votación abierta, quien ya votó no ve cómo va', async () => {
  const r = json(await enA('GET', `/api/evaluaciones?partido_id=${IA.votacion}`, undefined, 'jug2'))
  assert.deepEqual([r.abierto, r.yaVoto, r.resultados ?? null], [true, true, null])
})
await paso('reglas: borrar un partido devuelve el puntaje', async () => {
  await db.exec(`update fondo_movimientos set tipo = 'pendiente', monto = 0 where id='${IA.fondo}'`)
  const r = await adminA({ accion: 'eliminar_partido', partido_id: IA.pasado }, 'super')
  assert.equal(r.status, 200, r.texto)
  assert.equal(Number((await fila(`select habilidad h from profiles where id='${IA.jug}'`)).h), 3.091)
})
await paso('eliminar a quien solo está en A sí borra su cuenta', async () => {
  const r = await pedir({ m: 'POST', url: '/api/admin', body: { accion: 'eliminar_jugador', player_id: IA.jug2 }, quien: 'super', club: SLUG.a })
  assert.equal(r.status, 200, r.texto)
  assert.equal(await fila(`select 1 from auth.users where id='${IA.jug2}'`), undefined)
})

const plataforma = (body, quien = 'op', extra = {}) => pedir({ m: body ? 'POST' : 'GET', url: '/api/plataforma', body, quien, ...extra })
await paso('plataforma: quien no es operador no puede nada', async () => {
  for (const quien of ['super', 'admin', 'jug', 'P', null]) {
    for (const body of [undefined, { accion: 'crear_club', nombre: 'X', slug: 'colado' }, { accion: 'nombrar_superadmin', club_id: B, username: 'zzb_jug' }]) {
      const r = await plataforma(body, quien, { club: SLUG.a, cabeceras: falsos })
      assert.equal(r.status, quien ? 403 : 401, `${quien} ${body?.accion} → ${r.status}`)
      assert.ok(!r.texto.includes('PubB'))
    }
  }
  assert.equal(await fila(`select 1 from clubs where slug='colado'`), undefined)
  assert.deepEqual(cambios(refB, await huella(B)), [])
})
await paso('plataforma: la lista no trae datos de jugadores', async () => {
  const r = await plataforma()
  assert.equal(r.status, 200, r.texto)
  assert.equal(json(r).clubes.length, 2)
  assert.ok(json(r).clubes.every(c => c.tiene_superadmin && c.aprobados > 0))
  assert.ok(!/aaa_|zzb|@|personas/.test(r.texto), r.texto)
})
await paso('plataforma: crear club y nombrar su primer superadmin', async () => {
  for (const [body, estado] of [
    [{ accion: 'crear_club', nombre: 'Nuevo', slug: 'pubb' }, 409],
    [{ accion: 'crear_club', nombre: 'Nuevo', slug: 'admin' }, 400],
    [{ accion: 'crear_club', nombre: 'a\nb', slug: 'bueno' }, 400],
    [{ accion: 'crear_club', nombre: 'x'.repeat(41), slug: 'bueno' }, 400],
    [{ accion: 'crear_club', nombre: 'Nuevo', slug: 'Tercero', ciudad: 'Cali' }, 200],
  ]) assert.equal((await plataforma(body)).status, estado, JSON.stringify(body))
  const club = await fila(`select id from clubs where slug='tercero'`)
  assert.ok((await fila(`select count(*)::int c from app_settings where club_id='${club.id}'`)).c >= 9, 'sin ajustes')
  const nombrar = (username, club_id = club.id) => plataforma({ accion: 'nombrar_superadmin', club_id, username })
  assert.equal((await nombrar('zzb_jug', B)).status, 409, 'club en marcha')
  assert.equal((await nombrar('aaa_jug')).status, 404, 'perfil de otro club')
  const unirse = await pedir({ m: 'POST', url: '/api/miembro', body: { accion: 'unirse', username: 'dueno' }, quien: 'nuevo', club: 'tercero' })
  assert.equal(unirse.status, 200, unirse.texto)
  const unirse2 = await pedir({ m: 'POST', url: '/api/miembro', body: { accion: 'unirse', username: 'socio' }, quien: 'P', club: 'tercero' })
  assert.equal(unirse2.status, 200, unirse2.texto)
  const dos = await Promise.all([nombrar('dueno'), nombrar('socio'), nombrar('dueno')])
  const cuenta = async () => (await fila(`select count(*)::int c from profiles where club_id='${club.id}' and role='superadmin'`)).c
  assert.ok(await cuenta() <= 1, 'quedaron dos superadmin con dos clics')
  if (!await cuenta()) assert.equal((await nombrar('@Dueno')).status, 200, dos.map(r => r.texto).join(' '))
  assert.equal(await cuenta(), 1)
  assert.equal((await fila(`select aprobado from profiles where club_id='${club.id}' and role='superadmin'`)).aprobado, true)
  assert.equal((await nombrar('socio')).status, 409)
  const log = await sql(`select accion, user_id from activity_log where club_id='${club.id}' and accion in ('crear_club','nombrar_superadmin')`)
  assert.equal(new Set(log.map(l => l.accion)).size, 2, 'falta en activity_log')
  assert.ok(log.every(l => l.user_id === null))
  assert.deepEqual(cambios(refB, await huella(B)), [])
})
await paso('plataforma: si fallan los ajustes no queda el club a medias', async () => {
  await db.exec(`alter table app_settings add constraint trampa check (key <> 'usar_fondo') not valid`)
  try {
    assert.equal((await plataforma({ accion: 'crear_club', nombre: 'Roto', slug: 'roto' })).status, 500)
    assert.equal(await fila(`select 1 from clubs where slug='roto'`), undefined)
  } finally { await db.exec(`alter table app_settings drop constraint trampa`) }
})

await paso('permisos: las columnas privadas no salen al navegador', async () => {
  for (const [t, c] of [['profiles', 'email'], ['profiles', 'razon_ban'], ['profiles', 'fecha_liberacion'], ['profiles', 'uniform'], ['profiles', 'user_id'], ['invitados', 'email']])
    assert.equal((await fila(`select has_column_privilege('authenticated', 'public.${t}', '${c}', 'SELECT') v`)).v, false, `${t}.${c}`)
  const abiertas = await sql(`select table_name t, grantee g, privilege_type p from information_schema.role_table_grants
    where table_schema='public' and (grantee='anon' or (grantee='authenticated' and privilege_type <> 'SELECT'))`)
  assert.deepEqual(abiertas, [])
})
await paso('registro: el usuario se limpia en la base', async () => {
  const alta = async u => (await fila(`with n as (insert into auth.users (email, raw_user_meta_data) values ('x@x.test', '${JSON.stringify({ username: u, club_slug: SLUG.a })}') returning id) select id from n`)).id
  for (const [u, sale] of [['<b>Pepe</b> 9', /^bpepeb9$/], ['é!', /^jugador_[0-9a-f]{8}$/]])
    assert.match((await fila(`select username from profiles where id='${await alta(u)}'`)).username, sale)
})
// ── RLS directo, como el navegador ─────────────────────────────────────────
await paso('RLS: A no lee ni escribe B; pendiente no lee; P ve sus dos clubes', async () => {
  // Supabase da permisos de escritura a authenticated por defecto: que aguante RLS.
  await db.exec(`grant insert, update, delete on all tables in schema public to authenticated`)
  const como = async (uid, fn) => {
    await db.exec(`set role authenticated; set request.jwt.claim.sub = '${uid}'`)
    try { return await fn() } finally { await db.exec(`reset role; reset request.jwt.claim.sub`) }
  }
  const leer = async (t, donde) => {
    try { return (await db.query(`select club_id from public.${t} where ${donde}`)).rows.length }
    catch (e) { if (/permission denied/.test(e.message)) return 0; throw e }
  }
  for (const rol of ['super', 'admin', 'jug', 'pend', 'ban']) {
    for (const t of tablas) {
      const filaB = (await db.query(`select to_jsonb(x) j from public.${t} x where club_id='${B}' limit 1`)).rows[0]?.j
      await como(userId(rol), async () => {
        assert.equal(await leer(t, `club_id = '${B}'`), 0, `${rol} lee ${t} de B`)
        for (const q of [`update public.${t} set club_id = club_id where club_id='${B}' returning 1`, `delete from public.${t} where club_id='${B}' returning 1`]) {
          const r = await db.query(q).catch(e => { assert.match(e.message, /permission denied|row-level/); return { rows: [] } })
          assert.equal(r.rows.length, 0, `${rol} escribe ${t} de B`)
        }
        if (filaB) await assert.rejects(db.query(`insert into public.${t} select * from jsonb_populate_record(null::public.${t}, '${JSON.stringify(filaB).replace(/'/g, "''")}')`), /row-level security|permission denied/, `${rol} inserta en ${t} de B`)
        if (rol === 'pend') {
          const n = await leer(t, `club_id = '${A}'`)
          assert.equal(n, t === 'profiles' ? 1 : 0, `pendiente lee ${n} filas de ${t}`)
        }
      })
    }
  }
  await como(P_USER, async () => {
    const r = await db.query(`select distinct club_id from public.partidos`)
    assert.equal(r.rows.length, 2)
    await assert.rejects(db.query(`select email from public.profiles`), /permission denied/)
  })
})

// ── Informe ────────────────────────────────────────────────────────────────
console.log(`\n${resumen.length} casos de ruta/acción, ${n} peticiones, ${resumen.filter(r => r.controlOk).length} con control positivo, ${especiales.length} escenarios aparte`)
const con500 = resumen.filter(r => r.errores500)
if (con500.length) console.log('Respondieron 500 alguna vez (sin fuga por sí mismo):', con500.map(r => `${r.nombre} x${r.errores500}`).join(' · '))
const imprimir = (titulo, mapa) => {
  if (!mapa.size) return
  console.log(`\n${titulo}`)
  for (const [k, v] of mapa) console.log(`- ${k}\n    ${v.join('\n    ')}`)
}
if (mock.avisos.size) console.log('\nAvisos del Supabase de mentira:\n- ' + [...mock.avisos].slice(0, 30).join('\n- '))
imprimir('CONOCIDAS (por diseño, no hacen fallar la prueba):', conocidas)
imprimir('FUGAS:', fugas)
if (fallos.length) console.log('\nFALLOS DE LA PRUEBA:\n- ' + fallos.join('\n- '))
console.log(`\n${fugas.size || fallos.length ? 'FALLA' : 'PASA'}: ${fugas.size} fugas, ${fallos.length} fallos, ${conocidas.size} conocidas. Log de Next: ${nextLog}`)
limpiar()
process.exit(fugas.size || fallos.length ? 1 : 0)
