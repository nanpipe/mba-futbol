import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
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

  let body: { accion?: unknown; valor?: unknown }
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

  // ── Resolve a username-or-email to the email Supabase auth expects. ──
  // Login and password recovery both need this. It reveals only whether an
  // account exists, which the login form already surfaces via its generic
  // error — no extra field is returned.
  if (body.accion === 'email_de') {
    // Una persona en dos clubes tiene dos filas con el mismo correo.
    if (valor.includes('@')) {
      const { data, error } = await admin.from('profiles').select('email').eq('email', valor).limit(1)
      if (error) return NextResponse.json({ error: 'Error interno' }, { status: 500 })
      return NextResponse.json({ ok: true, email: data?.[0]?.email ?? null })
    }

    let consulta = admin.from('profiles').select('user_id').eq('username', valor)
    if (clubExplicito(req)) consulta = consulta.eq('club_id', getClubId(req))
    const { data, error } = await consulta.limit(20)
    if (error) return NextResponse.json({ error: 'Error interno' }, { status: 500 })

    const personas = [...new Set((data ?? []).map(p => p.user_id as string))]
    if (personas.length > 1) return NextResponse.json({ ok: true, email: null, ambiguo: true })
    if (!personas.length) return NextResponse.json({ ok: true, email: null })

    // El correo de Auth: el de profiles lo puede editar un superadmin.
    const { data: auth } = await admin.auth.admin.getUserById(personas[0])
    return NextResponse.json({ ok: true, email: auth?.user?.email ?? null })
  }

  return NextResponse.json({ error: 'Acción no reconocida' }, { status: 400 })
}
