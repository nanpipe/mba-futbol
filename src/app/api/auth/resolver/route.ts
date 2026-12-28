import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { isEmail, isString } from '@/lib/validation'
import { isRateLimited, getClientIp } from '@/lib/rateLimit'
import { clubExplicito, getClubId, getClubNombre } from '@/lib/club'
import { sendRecuperacionEmail, APP_URL } from '@/lib/email'

export const dynamic = 'force-dynamic'

/**
 * Pre-authentication lookups against `profiles`, done server-side.
 *
 * The login, signup and password-recovery screens used to query `profiles`
 * straight from the browser, before any session exists — so those reads ran as
 * `anon` and only worked because a permissive policy exposed the whole table
 * (email, ip_registro, role and all) to anyone holding the public anon key.
 * Moving them here lets that policy be closed without breaking the flows.
 *
 * Returns the minimum each screen needs and nothing else.
 */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req)
  if (isRateLimited(`auth-resolver:${ip}`, 30, 15 * 60 * 1000)) {
    return NextResponse.json({ error: 'Demasiados intentos. Intenta más tarde.' }, { status: 429 })
  }

  let body: { accion?: unknown; valor?: unknown; password?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 }) }

  if (!isString(body.valor, 1, 160)) {
    return NextResponse.json({ error: 'Valor inválido' }, { status: 400 })
  }
  const valor = (body.valor as string).trim().toLowerCase()
  const admin = createAdminClient()

  // ── Is this username taken? Signup only needs a yes/no. ──
  // El usuario es único dentro de cada club, no en toda la plataforma.
  if (body.accion === 'username_disponible') {
    const { data, error } = await admin
      .from('profiles').select('id').eq('club_id', getClubId(req)).eq('username', valor).maybeSingle()
    if (error) return NextResponse.json({ error: 'Error interno' }, { status: 500 })
    return NextResponse.json({ ok: true, disponible: !data })
  }

  // ── Entrar con usuario, recuperar con usuario o correo ──
  // El correo se busca y se usa aquí: nunca sale en la respuesta. Quien entra
  // con su correo no pasa por esta ruta, va directo a Supabase Auth.
  if (body.accion === 'entrar' || body.accion === 'recuperar') {
    const entrar = body.accion === 'entrar'
    if (entrar && !isString(body.password, 1, 200)) {
      return NextResponse.json({ error: 'Valor inválido' }, { status: 400 })
    }
    if (!entrar && isRateLimited(`recuperar:${valor}`, 5, 60 * 60 * 1000)) {
      return NextResponse.json({ error: 'Ya pediste varios enlaces. Revisa el spam o intenta en una hora.' }, { status: 429 })
    }
    // Por usuario, aunque cambien de IP. Quien quede frenado puede entrar con su correo.
    if (entrar && isRateLimited(`entrar:${valor}`, 30, 15 * 60 * 1000)) {
      return NextResponse.json({ error: 'Demasiados intentos con ese usuario. Entra con tu correo o intenta más tarde.' }, { status: 429 })
    }
    if (!entrar && isEmail(valor)) return enviarEnlace(req, admin, valor)

    let consulta = admin.from('profiles').select('user_id').eq('username', valor)
    if (clubExplicito(req)) consulta = consulta.eq('club_id', getClubId(req))
    const { data, error } = await consulta.limit(20)
    if (error) return NextResponse.json({ error: 'Error interno. Intenta de nuevo.' }, { status: 500 })

    const personas = [...new Set((data ?? []).map(p => p.user_id as string))]
    if (personas.length > 1) {
      return NextResponse.json({ error: 'Ese usuario existe en más de un club. Usa tu correo.' }, { status: 409 })
    }

    // El correo de Auth: el de profiles lo puede editar un superadmin.
    const email = personas.length
      ? (await admin.auth.admin.getUserById(personas[0])).data?.user?.email
      : undefined
    if (!email) {
      return entrar
        ? NextResponse.json({ error: 'Usuario o contraseña incorrectos.' }, { status: 401 })
        : NextResponse.json({ ok: true }) // no se dice si existe
    }

    if (!entrar) return enviarEnlace(req, admin, email)

    // Deja la sesión en las cookies.
    const supabase = await createClient()
    const { error: errAuth } = await supabase.auth.signInWithPassword({ email, password: body.password as string })
    if (errAuth) return NextResponse.json({ error: 'Usuario o contraseña incorrectos.' }, { status: 401 })
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Acción no reconocida' }, { status: 400 })
}

/**
 * El enlace lleva su propio token. El de resetPasswordForEmail solo abre en el
 * navegador que lo pidió: pedido desde la app instalada y abierto desde el
 * correo (Safari, Gmail) siempre fallaba.
 */
async function enviarEnlace(req: NextRequest, admin: ReturnType<typeof createAdminClient>, email: string) {
  // Por destinatario: pedirlo con el usuario y con el correo llega al mismo buzón.
  if (isRateLimited(`correo-acceso:${email.toLowerCase()}`, 5, 60 * 60 * 1000)) return NextResponse.json({ ok: true })
  const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email })
  // Igual que Supabase: no se dice si ese correo tiene cuenta.
  if (error?.code === 'user_not_found' || error?.status === 404) return NextResponse.json({ ok: true })
  const token = data?.properties?.hashed_token
  const fallo = NextResponse.json({ error: 'Error al enviar el correo. Intenta de nuevo.' }, { status: 502 })
  if (error || !token) { console.error('[resolver] generateLink:', error?.message); return fallo }

  const envio = await sendRecuperacionEmail({
    email,
    enlace: `${APP_URL}/actualizar-password?token_hash=${encodeURIComponent(token)}&type=recovery`,
    clubNombre: getClubNombre(req),
  })
  if (!envio.ok) { console.error('[resolver] correo de recuperación:', envio.error); return fallo }
  return NextResponse.json({ ok: true })
}
