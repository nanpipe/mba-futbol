// Supabase de mentira sobre PGlite: lo que las rutas usan de PostgREST, Auth,
// Storage y Resend. No es PostgREST: si una consulta usa algo que aquí no está,
// responde error y queda en `avisos`.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

export async function cargarPglite() {
  const raices = [process.env.PGLITE_DIR, import.meta.dirname].filter(Boolean)
  for (const raiz of raices) {
    try {
      const req = createRequire(path.join(raiz, 'x.js'))
      const de = m => import(pathToFileURL(req.resolve(m)))
      return {
        PGlite: (await de('@electric-sql/pglite')).PGlite,
        uuid_ossp: (await de('@electric-sql/pglite/contrib/uuid_ossp')).uuid_ossp,
        pgcrypto: (await de('@electric-sql/pglite/contrib/pgcrypto')).pgcrypto,
      }
    } catch { /* la siguiente */ }
  }
  throw new Error('Falta PGlite. Una vez: npm install --no-save --prefix scripts/aislamiento @electric-sql/pglite@0.6 ' +
    '(o PGLITE_DIR=<carpeta que lo tenga en node_modules>)')
}

export async function crearBase(esquema) {
  const { PGlite, uuid_ossp, pgcrypto } = await cargarPglite()
  const db = new PGlite({ extensions: { uuid_ossp, pgcrypto } })
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
  create schema auth;create table auth.users(id uuid primary key default gen_random_uuid(),email text,raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner uuid);alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1]$$;
  grant usage on schema auth, storage to authenticated; grant all on storage.objects to authenticated;`)
  await db.exec(fs.readFileSync(esquema, 'utf8'))
  return db
}

const id = s => '"' + String(s).replace(/"/g, '') + '"'
const lit = v => v === null ? 'null' : "'" + String(v).replace(/'/g, "''") + "'"

export async function iniciar({ db, serviceKey }) {
  const correos = []        // lo que se habría enviado por Resend
  const storage = new Map() // "bucket/ruta" -> bytes
  const avisos = new Set()
  const fks = (await db.query(`
    select c.conname, c.conrelid::regclass::text tabla, a.attname col, c.confrelid::regclass::text destino
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace`)).rows
  const columnas = {}
  for (const r of (await db.query(`select table_name t, column_name c, data_type d from information_schema.columns where table_schema = 'public'`)).rows) {
    (columnas[r.t] ??= {})[r.c] = r.d
  }

  // ── select=a,b,rel!hint(c,d) ────────────────────────────────────────────
  const partir = s => {
    const out = []; let n = 0, act = ''
    for (const ch of s) {
      if (ch === '(') n++
      if (ch === ')') n--
      if (ch === ',' && !n) { out.push(act); act = '' } else act += ch
    }
    if (act) out.push(act)
    return out.map(x => x.trim()).filter(Boolean)
  }
  const arbol = sel => partir(sel || '*').map(p => {
    const m = p.match(/^(?:(\w+):)?(\w+)((?:!\w+)*)\((.*)\)$/s)
    if (!m) return { col: p }
    const marcas = m[3].split('!').filter(Boolean)
    return {
      alias: m[1] || m[2], tabla: m[2], inner: marcas.includes('inner'),
      hint: marcas.find(x => x !== 'inner' && x !== 'left'), hijos: arbol(m[4]),
    }
  })

  function relacion(padre, e) {
    const sirve = f => !e.hint || e.hint === f.col || e.hint === f.conname
    const uno = fks.filter(f => f.tabla === padre && f.destino === e.tabla && sirve(f))
    const muchos = fks.filter(f => f.tabla === e.tabla && f.destino === padre && sirve(f))
    const todas = [...uno.map(f => ({ ...f, uno: true })), ...muchos.map(f => ({ ...f, uno: false }))]
    if (todas.length !== 1) throw { code: todas.length ? 'PGRST201' : 'PGRST200', message: `relación ${padre} → ${e.tabla}: ${todas.length}` }
    return todas[0]
  }

  // ── filtros ─────────────────────────────────────────────────────────────
  function condicion(tabla, alias, col, expr) {
    const m = expr.match(/^(not\.)?(\w+)\.(.*)$/s)
    if (!m || !columnas[tabla]?.[col]) throw { code: '42703', message: `filtro no soportado: ${tabla}.${col}=${expr}` }
    const [, neg, op, val] = m
    const c = `${alias}.${id(col)}`
    const simple = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' }
    let s
    if (simple[op]) s = `${c} ${simple[op]} ${lit(val)}`
    else if (op === 'is') s = `${c} is ${['null', 'true', 'false'].includes(val) ? val : 'null'}`
    else if (op === 'in') {
      const lista = val.replace(/^\(|\)$/g, '').split(',').filter(Boolean).map(v => lit(v.replace(/^"|"$/g, '')))
      s = lista.length ? `${c} in (${lista})` : 'false'
    } else if (op === 'cs') {
      // Sin convertir: `{a,b}` sobre jsonb falla aquí igual que en PostgREST.
      s = `${c} @> ${lit(val)}`
    } else throw { code: 'PGRST100', message: 'operador no soportado: ' + op }
    return neg ? `not (${s})` : s
  }

  const RESERVADOS = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'])
  function donde(tabla, alias, params, ruta) {
    const out = []
    for (const [k, v] of params) {
      if (RESERVADOS.has(k)) continue
      const partes = k.split('.')
      const col = partes.pop()
      if (partes.join('.') !== ruta) continue
      out.push(condicion(tabla, alias, col, v))
    }
    return out
  }

  // Objeto json de una fila de `tabla` (alias), con sus embebidos, más las
  // condiciones que los !inner imponen a la fila padre.
  let n = 0
  function objeto(tabla, alias, nodos, params, ruta) {
    const cols = [], exige = []
    let estrella = false
    for (const e of nodos) {
      if (!e.tabla) {
        if (e.col === '*') estrella = true
        else {
          const [a, c = a] = e.col.split(':')
          if (!columnas[tabla]?.[c]) throw { code: '42703', message: `columna ${tabla}.${c}` }
          cols.push(`jsonb_build_object(${lit(a)}, ${alias}.${id(c)})`)
        }
        continue
      }
      const r = relacion(tabla, e)
      const h = 't' + ++n
      const hr = ruta ? `${ruta}.${e.alias}` : e.alias
      const sub = objeto(e.tabla, h, e.hijos, params, hr)
      const union = r.uno ? `${h}.id = ${alias}.${id(r.col)}` : `${h}.${id(r.col)} = ${alias}.id`
      const w = [union, ...donde(e.tabla, h, params, hr), ...sub.exige].join(' and ')
      const desde = `from public.${id(e.tabla)} ${h} where ${w}`
      cols.push(`jsonb_build_object(${lit(e.alias)}, ${r.uno
        ? `(select ${sub.json} ${desde} limit 1)`
        : `(select coalesce(jsonb_agg(${sub.json}), '[]'::jsonb) ${desde})`})`)
      if (e.inner) exige.push(`exists (select 1 ${desde})`)
    }
    const partes = estrella ? [`to_jsonb(${alias})`, ...cols] : cols
    return { json: partes.length ? partes.join(' || ') : `'{}'::jsonb`, exige }
  }

  function filtroRaiz(tabla, params, exige) {
    const w = [...donde(tabla, 'r', params, ''), ...exige]
    return w.length ? 'where ' + w.join(' and ') : ''
  }

  async function consultar(tabla, params, { contar }) {
    const sub = objeto(tabla, 'r', arbol(params.get('select')), params, '')
    const w = filtroRaiz(tabla, params, sub.exige)
    const orden = (params.get('order') || '').split(',').filter(Boolean).map(o => {
      const [c, ...m] = o.split('.')
      return `r.${id(c)} ${m.includes('desc') ? 'desc' : 'asc'}${m.includes('nullslast') ? ' nulls last' : m.includes('nullsfirst') ? ' nulls first' : ''}`
    })
    const lim = params.get('limit'), off = params.get('offset')
    const sql = `select (${sub.json})::text j from public.${id(tabla)} r ${w}` +
      (orden.length ? ' order by ' + orden : '') +
      (lim ? ` limit ${Number(lim)}` : '') + (off ? ` offset ${Number(off)}` : '')
    const filas = (await db.query(sql)).rows.map(x => JSON.parse(x.j))
    const total = contar ? (await db.query(`select count(*)::int c from public.${id(tabla)} r ${w}`)).rows[0].c : filas.length
    return { filas, total }
  }

  async function escribir(metodo, tabla, params, cuerpo, prefer) {
    const sub = objeto(tabla, 'r', arbol(params.get('select')), params, '')
    let sql
    if (metodo === 'POST') {
      const filas = Array.isArray(cuerpo) ? cuerpo : [cuerpo]
      if (!filas.length) return []
      const cols = [...new Set(filas.flatMap(Object.keys))]
      for (const c of cols) if (!columnas[tabla]?.[c]) throw { code: 'PGRST204', message: `columna ${tabla}.${c}` }
      // json_populate_record convierte cada valor al tipo de su columna.
      const valores = `select ${cols.map(c => 'p.' + id(c))} from json_populate_recordset(null::public.${id(tabla)}, ${lit(JSON.stringify(filas))}) p`
      let conflicto = ''
      if (prefer.includes('resolution=')) {
        const clave = (params.get('on_conflict') || 'id').split(',')
        const set = cols.filter(c => !clave.includes(c)).map(c => `${id(c)} = excluded.${id(c)}`)
        conflicto = ` on conflict (${clave.map(id)}) ` +
          (prefer.includes('ignore-duplicates') || !set.length ? 'do nothing' : 'do update set ' + set)
      }
      sql = `insert into public.${id(tabla)} as r (${cols.map(id)}) ${valores}${conflicto}`
    } else {
      const w = filtroRaiz(tabla, params, sub.exige)
      // PostgREST sin filtro borra o pisa toda la tabla; que la prueba lo vea.
      if (!w) avisos.add(`${metodo} sobre ${tabla} SIN filtro`)
      if (metodo === 'PATCH') {
        const cols = Object.keys(cuerpo)
        if (!cols.length) return []
        for (const c of cols) if (!columnas[tabla]?.[c]) throw { code: 'PGRST204', message: `columna ${tabla}.${c}` }
        const set = cols.map(c => `${id(c)} = p.${id(c)}`)
        sql = `update public.${id(tabla)} r set ${set} from json_populate_record(null::public.${id(tabla)}, ${lit(JSON.stringify(cuerpo))}) p ${w}`
      } else {
        sql = `delete from public.${id(tabla)} r ${w}`
      }
    }
    return (await db.query(`${sql} returning (${sub.json})::text j`)).rows.map(x => JSON.parse(x.j))
  }

  async function rpc(nombre, args) {
    const lista = Object.entries(args ?? {}).map(([k, v]) => `${id(k)} => ${lit(v)}`)
    const f = (await db.query(`select proretset, prorettype::regtype::text t from pg_proc where proname = ${lit(nombre)} and pronamespace = 'public'::regnamespace`)).rows[0]
    if (!f) throw { code: 'PGRST202', message: 'no existe la función ' + nombre }
    const r = await db.query(`select * from public.${id(nombre)}(${lista})`)
    if (f.t === 'void') return null
    return f.proretset ? r.rows : r.rows[0]?.[nombre] ?? null
  }

  // Una sola conexión: las peticiones van en fila para no mezclar roles.
  let cola = Promise.resolve()
  const enFila = fn => (cola = cola.then(fn, fn))

  const leerJwt = t => {
    try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64url')) } catch { return null }
  }
  const usuario = u => u && ({
    id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email,
    app_metadata: {}, user_metadata: u.raw_user_meta_data ?? {}, created_at: '2026-01-01T00:00:00Z',
  })
  const buscarUsuario = async uid => (await db.query(`select * from auth.users where id::text = ${lit(uid)}`)).rows[0]

  async function atender(req, cuerpoCrudo) {
    const url = new URL(req.url, 'http://x')
    const p = url.pathname
    const token = (req.headers.authorization || '').replace(/^Bearer /, '')
    const json = () => cuerpoCrudo.length ? JSON.parse(cuerpoCrudo.toString()) : {}

    if (p === '/emails') { correos.push(json()); return [200, { id: crypto.randomUUID() }] }

    if (p.startsWith('/auth/v1/')) {
      const ruta = p.slice(9)
      // Sesión desde el navegador (--servir). Datos de mentira: cualquier contraseña vale menos 'mala'.
      if (ruta === 'token' || ruta === 'signup') {
        const { email, password, data, refresh_token } = json()
        let u
        if (ruta === 'signup') {
          if ((await db.query(`select 1 from auth.users where email = ${lit(email)}`)).rows.length) return [422, { msg: 'User already registered' }]
          u = (await db.query(`insert into auth.users (email, raw_user_meta_data) values (${lit(email)}, ${lit(JSON.stringify(data ?? {}))}) returning *`)).rows[0]
        } else if (password) u = password === 'mala' ? null : (await db.query(`select * from auth.users where email = ${lit(email)}`)).rows[0]
        else u = await buscarUsuario(refresh_token ?? '')
        if (!u) return [400, { error: 'invalid_grant', msg: 'Invalid login credentials' }]
        const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
        const access_token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, role: 'authenticated', exp: 4102444800 })}.firma`
        return [200, { access_token, refresh_token: u.id, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: { ...usuario(u), identities: [{ id: u.id }] } }]
      }
      if (ruta === 'logout') return [204]
      if (ruta === 'recover') return [200, {}]
      if (ruta === 'user') {
        const u = await buscarUsuario(leerJwt(token)?.sub ?? '')
        return u ? [200, usuario(u)] : [401, { msg: 'sin sesión' }]
      }
      if (token !== serviceKey) return [403, { msg: 'solo servidor' }]
      const m = ruta.match(/^admin\/users\/([^/]+)$/)
      if (m) {
        const u = await buscarUsuario(m[1])
        if (!u) return [404, { msg: 'User not found' }]
        if (req.method === 'DELETE') { await db.query(`delete from auth.users where id = ${lit(u.id)}`); return [200, {}] }
        if (req.method === 'PUT') { avisos.add('updateUserById sobre ' + u.email); return [200, usuario(u)] }
        return [200, usuario(u)]
      }
      if (ruta === 'admin/generate_link') {
        if (!(await db.query(`select 1 from auth.users where email = ${lit(json().email)}`)).rows.length) return [404, { code: 'user_not_found', msg: 'User with this email not found' }]
        return [200, { ...usuario({ id: crypto.randomUUID(), email: json().email }), hashed_token: 'tok', action_link: 'x', verification_type: 'recovery' }]
      }
      return [404, { msg: 'auth no soportado: ' + ruta }]
    }

    if (p.startsWith('/storage/v1/object')) {
      const resto = decodeURIComponent(p.slice('/storage/v1/object'.length)).replace(/^\//, '')
      if (token !== serviceKey) return [403, { message: 'solo servidor' }]
      if (resto.startsWith('list/')) {
        const pref = resto.slice(5) + '/' + (json().prefix ? json().prefix.replace(/\/$/, '') + '/' : '')
        return [200, [...storage.keys()].filter(k => k.startsWith(pref)).map(k => ({ name: k.slice(pref.length), id: k }))]
      }
      if (req.method === 'DELETE') { for (const k of json().prefixes ?? []) storage.delete(`${resto}/${k}`); return [200, []] }
      storage.set(resto, cuerpoCrudo.length)
      return [200, { Key: resto, Id: resto }]
    }

    const m = p.match(/^\/rest\/v1\/(rpc\/)?(\w+)$/)
    if (!m) return [404, { message: 'no soportado: ' + p }]
    const prefer = req.headers.prefer || ''
    const servidor = token === serviceKey
    const sub = servidor ? null : leerJwt(token)?.sub
    if (!servidor) await db.exec(`set role ${sub ? 'authenticated' : 'anon'}; set request.jwt.claim.sub = ${lit(sub ?? '')}`)
    try {
      if (m[1]) { const r = await rpc(m[2], json()); return r === null ? [204] : [200, r] }
      const tabla = m[2]
      if (!columnas[tabla]) return [404, { code: '42P01', message: 'no existe ' + tabla }]
      const contar = /count=/.test(prefer)
      let filas, total, estado = 200
      if (req.method === 'GET' || req.method === 'HEAD') {
        ({ filas, total } = await consultar(tabla, url.searchParams, { contar }))
      } else {
        filas = await escribir(req.method, tabla, url.searchParams, req.method === 'DELETE' ? null : json(), prefer)
        total = filas.length
        estado = req.method === 'POST' ? 201 : 200
        if (!prefer.includes('return=representation')) return [estado === 201 ? 201 : 204, undefined, { 'Content-Range': `*/${total}` }]
      }
      const headers = { 'Content-Range': `${filas.length ? `0-${filas.length - 1}` : '*'}/${contar ? total : '*'}` }
      if (req.method === 'HEAD') return [200, undefined, headers]
      if ((req.headers.accept || '').includes('vnd.pgrst.object')) {
        if (filas.length !== 1) return [406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${filas.length} rows`, hint: null }]
        return [estado, filas[0], headers]
      }
      return [estado, filas, headers]
    } finally {
      if (!servidor) await db.exec('reset role; reset request.jwt.claim.sub')
    }
  }

  const server = http.createServer((req, res) => {
    const origen = req.headers.origin
    if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origen ?? '')) {
      res.setHeader('Access-Control-Allow-Origin', origen)
      res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] ?? '*')
      res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,POST,PUT,PATCH,DELETE')
      res.setHeader('Access-Control-Expose-Headers', 'Content-Range')
      if (req.method === 'OPTIONS') return res.writeHead(204).end()
    }
    const trozos = []
    req.on('data', c => trozos.push(c))
    req.on('end', () => enFila(async () => {
      let status, body, headers
      try {
        [status, body, headers] = await atender(req, Buffer.concat(trozos))
      } catch (e) {
        // Los errores de Postgres (23505, 22P02…) salen como en PostgREST.
        if (!['23505', '23503', '22P02', 'PGRST116'].includes(e.code)) avisos.add(`${req.method} ${req.url.slice(0, 160)} → ${e.code} ${e.message}`)
        status = e.code === '23505' ? 409 : 400
        body = { code: e.code, message: e.message, details: null, hint: null }
      }
      res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
      res.end(body === undefined ? undefined : JSON.stringify(body))
    }))
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}`, correos, storage, avisos, enFila, cerrar: () => server.close() }
}
