import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { CLUB_COOKIE, MBAFC_CLUB_ID, opcionesCookieClub } from '@/lib/club'
import { HOST_VIEJO, slugValido } from '@/lib/slugs'

// ─── Constants ───────────────────────────────────────────────────────────────
const ALLOWED_ORIGINS = new Set([
  process.env.NEXT_PUBLIC_SITE_URL ?? 'https://futbolmba.com',
  'http://localhost:3000',
  'http://localhost:3001',
])

// ─── Rate limiter (in-memory, resets per cold start) ─────────────────────────
const rateLimitMap = new Map<string, { count: number; resetAt: number }>()

const RATE_WINDOWS: Record<string, { limit: number; windowMs: number }> = {
  // Holgados: muchos celulares salen por la misma IP del operador. La fuerza
  // bruta de contraseñas la frena Supabase Auth, no la visita a la pantalla.
  '/login':              { limit: 60,  windowMs: 600_000  },
  '/registro':           { limit: 40,  windowMs: 3_600_000 },
  '/recuperar':          { limit: 40,  windowMs: 3_600_000 },
  // En la apertura todos entran en el mismo minuto, a veces desde la misma IP.
  // El tope por persona lo pone la ruta (auditoría de performance, punto 3).
  '/api/inscripciones':  { limit: 200, windowMs: 60_000 },
  '/api/push/subscribe': { limit: 40,  windowMs: 60_000 },
  '/api/push/test':      { limit: 5,   windowMs: 60_000 },
  '/api/admin':          { limit: 60,  windowMs: 60_000 },
  '/api/notify':         { limit: 10,  windowMs: 60_000 },
  '/api/perfil':         { limit: 15,  windowMs: 60_000 },
  '/api/invitados':      { limit: 20,  windowMs: 60_000 },
  default:               { limit: 120, windowMs: 60_000 },
}

function getRateConfig(pathname: string) {
  for (const [prefix, config] of Object.entries(RATE_WINDOWS)) {
    if (prefix !== 'default' && pathname.startsWith(prefix)) return config
  }
  return RATE_WINDOWS.default
}

function checkRateLimit(ip: string, pathname: string): boolean {
  const key = `${ip}:${pathname.split('/').slice(0, 4).join('/')}`
  const now = Date.now()
  const config = getRateConfig(pathname)
  const entry = rateLimitMap.get(key)
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + config.windowMs })
    return true
  }
  if (entry.count >= config.limit) return false
  entry.count++
  return true
}

// ─── Club resolver ───────────────────────────────────────────────────────────
type Club = { id: string; nombre?: string; slug: string; subscription_status?: string }

// Guarda también los que no existen (60 s), para que probar enlaces al azar no
// sea una consulta por petición. Con tope: la clave la escribe el visitante.
const clubCache = new Map<string, { club: Club | null; expires: number }>()
const CACHE_MAX = 500

async function resolveClub(col: 'id' | 'slug', valor: string): Promise<Club | null | 'error'> {
  const key = `${col}:${valor}`
  const cached = clubCache.get(key)
  if (cached && Date.now() < cached.expires) return cached.club

  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )
    const { data, error } = await supabase
      .from('clubs')
      .select('id, nombre, slug, subscription_status')
      .eq(col, valor)
      .maybeSingle()
    if (error) throw error

    if (clubCache.size >= CACHE_MAX) clubCache.delete(clubCache.keys().next().value!)
    clubCache.set(key, { club: data, expires: Date.now() + (data ? 5 * 60_000 : 60_000) })
    return data
  } catch (err) {
    console.error('[middleware] club:', err)
    return 'error'
  }
}

const CLUB_HEADERS = ['x-club-id', 'x-club-slug', 'x-club-nombre', 'x-club-status', 'x-club-explicito']

// ─── Main middleware ──────────────────────────────────────────────────────────
export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl
  const hostname = request.headers.get('host') ?? ''

  // ── Mudanza a futbolmba.com ──────────────────────────────────────────────
  if (hostname === 'mba.futbolmba.com' || hostname === 'www.futbolmba.com') {
    const destino = new URL('https://futbolmba.com')
    // Asignado y no concatenado: "//otro.com" como ruta no cambia de sitio.
    destino.pathname = pathname
    destino.search = request.nextUrl.search
    return NextResponse.redirect(destino, 308)
  }
  if (hostname === 'futbolmba.com' && pathname === '/mudanza') {
    return NextResponse.redirect(new URL('/', request.url))
  }
  // La dirección vieja no redirige: la app instalada abriría la nueva en un
  // navegador incrustado y nadie se enteraría de que tiene que reinstalar.
  if (hostname === HOST_VIEJO) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'La app se mudó a futbolmba.com' }, { status: 410 })
    }
    const limpios = new Headers(request.headers)
    for (const h of CLUB_HEADERS) limpios.delete(h)
    return NextResponse.rewrite(new URL('/mudanza', request.url), { request: { headers: limpios } })
  }

  // ── CORS: block API requests from unexpected origins ──────────────────────
  if (pathname.startsWith('/api/')) {
    const origin = request.headers.get('origin')
    // La propia dirección siempre vale: cada club entra por la suya.
    if (origin && origin !== `https://${hostname}` && !ALLOWED_ORIGINS.has(origin)) {
      return new NextResponse(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      })
    }
  }

  // ── Rate limiting ─────────────────────────────────────────────────────────
  const ip =
    request.headers.get('x-real-ip') ??
    request.headers.get('x-forwarded-for')?.split(',').pop()?.trim() ??
    '127.0.0.1'

  if (!checkRateLimit(ip, pathname)) {
    return new NextResponse(
      JSON.stringify({ error: 'Demasiadas solicitudes. Intenta de nuevo en un momento.' }),
      {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '60' },
      }
    )
  }

  // ── /<slug> — la entrada de cada club ────────────────────────────────────
  // Pone la cookie y redirige a la misma ruta sin el slug.
  let entrada: { slug: string; destino: URL } | null = null
  const [, primero = '', ...resto] = pathname.split('/')
  if ((request.method === 'GET' || request.method === 'HEAD') && slugValido(primero)) {
    const encontrado = await resolveClub('slug', primero)
    if (encontrado && encontrado !== 'error') {
      // Las barras de sobra se quitan: "//otro.com" sería otro sitio.
      const ruta = '/' + resto.join('/').replace(/^\/+/, '')
      entrada = { slug: encontrado.slug, destino: new URL(ruta + request.nextUrl.search, request.url) }
    }
  }

  // ── Club activo ──────────────────────────────────────────────────────────
  // Resolved BEFORE the response is built, so the values can be forwarded to
  // route handlers as REQUEST headers. Setting them on the response only sends
  // them to the browser — handlers never saw them, so getClubId(req) was
  // reading whatever the caller chose to send.
  const cookie = request.cookies.get(CLUB_COOKIE)?.value
  let club: Club | null = null
  let explicito = false
  let borrarCookie = false
  if (cookie !== undefined && !entrada) {
    const resuelto = slugValido(cookie) ? await resolveClub('slug', cookie) : null
    if (resuelto === 'error') {
      // Mejor no responder que responder con los datos de otro club.
      if (pathname.startsWith('/api/')) {
        return NextResponse.json({ error: 'Servicio no disponible. Intenta de nuevo.' }, { status: 503 })
      }
    } else if (resuelto) {
      club = resuelto
      explicito = true
    } else {
      borrarCookie = true
    }
  }
  if (!club) {
    const porDefecto = await resolveClub('id', MBAFC_CLUB_ID)
    club = porDefecto && porDefecto !== 'error' ? porDefecto : { id: MBAFC_CLUB_ID, slug: 'mba' }
  }

  // Strip anything the caller sent under these names before setting our own.
  // Without this a request could carry x-club-id and read another tenant.
  const reqHeaders = new Headers(request.headers)
  for (const h of CLUB_HEADERS) reqHeaders.delete(h)
  reqHeaders.set('x-club-id', club.id)
  reqHeaders.set('x-club-slug', club.slug)
  if (club.nombre) reqHeaders.set('x-club-nombre', encodeURIComponent(club.nombre))
  if (club.subscription_status) reqHeaders.set('x-club-status', club.subscription_status)
  if (explicito) reqHeaders.set('x-club-explicito', '1')

  // ── Supabase session refresh ──────────────────────────────────────────────
  let supabaseResponse = NextResponse.next({ request: { headers: reqHeaders } })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet: { name: string; value: string; options?: object }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          // Para que las rutas lean la sesión ya refrescada y no la vencida.
          reqHeaders.set('cookie', request.headers.get('cookie') ?? '')
          supabaseResponse = NextResponse.next({ request: { headers: reqHeaders } })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Solo para renovar la sesión cuando el token venció (escribe las cookies
  // nuevas arriba). Nada aquí decide permisos con esto: cada ruta verifica la
  // sesión por su cuenta (miembroActual → getUser). getSession no viaja a
  // Supabase mientras el token siga vigente; getUser lo hacía en TODAS las
  // peticiones, y cada llamada a la API pagaba dos viajes a Auth
  // (docs/auditoria-performance.md, punto 2).
  await supabase.auth.getSession()

  if (entrada) {
    const redireccion = NextResponse.redirect(entrada.destino)
    supabaseResponse.cookies.getAll().forEach(c => redireccion.cookies.set(c))
    redireccion.cookies.set(CLUB_COOKIE, entrada.slug, opcionesCookieClub(request))
    return redireccion
  }

  if (borrarCookie) supabaseResponse.cookies.set(CLUB_COOKIE, '', { path: '/', maxAge: 0 })

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico|icon-|manifest\\.json|sw\\.js|.*\\.png|.*\\.svg).*)',],
}
