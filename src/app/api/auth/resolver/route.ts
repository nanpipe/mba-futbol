import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { isString } from '@/lib/validation'
import { isRateLimited, getClientIp } from '@/lib/rateLimit'
import { clubExplicito, getClubId } from '@/lib/club'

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

  // ── Entrar y recuperar con usuario ──
  // El correo se busca y se usa aquí: nunca sale en la respuesta. Quien escribe
  // su correo no pasa por esta ruta, va directo a Supabase Auth.
  if (body.accion === 'entrar' || body.accion === 'recuperar') {
    const entrar = body.accion === 'entrar'
    if (entrar && !isString(body.password, 1, 200)) {
      return NextResponse.json({ error: 'Valor inválido' }, { status: 400 })
    }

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
        : NextResponse.json({ error: 'Usuario no encontrado.' }, { status: 404 })
    }

    // Deja en las cookies la sesión (entrar) o el código del enlace (recuperar).
    const supabase = await createClient()
    if (entrar) {
      const { error: errAuth } = await supabase.auth.signInWithPassword({ email, password: body.password as string })
      if (errAuth) return NextResponse.json({ error: 'Usuario o contraseña incorrectos.' }, { status: 401 })
    } else {
      const { error: errAuth } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${new URL(req.url).origin}/api/auth/callback?next=/actualizar-password`,
      })
      if (errAuth) return NextResponse.json({ error: 'Error al enviar el correo. Intenta de nuevo.' }, { status: 502 })
    }
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Acción no reconocida' }, { status: 400 })
}
