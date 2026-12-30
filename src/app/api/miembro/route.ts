import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { CLUB_COOKIE, clubExplicito, getClubId, opcionesCookieClub } from '@/lib/club'
import { tieneAcceso } from '@/lib/miembro'
import type { RespuestaMiembro } from '@/lib/miembroCliente'
import { notifyAdmins } from '@/lib/notifyAdmins'
import { logActivity } from '@/lib/activityLog'
import { isRateLimited, getClientIp } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

type Fila = NonNullable<RespuestaMiembro['perfil']> & {
  club_id: string
  clubs: { slug: string; nombre: string }
}

const fallo = (msg: string) => {
  console.error('[miembro]', msg)
  return NextResponse.json({ error: 'Error interno. Intenta de nuevo.' }, { status: 500 })
}

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const admin = createAdminClient()
  const [{ data, error }, { data: op }] = await Promise.all([
    admin.from('profiles')
      .select('id, club_id, username, role, avatar_url, baneado, aprobado, uniform, clubs(slug, nombre)')
      .eq('user_id', user.id),
    admin.from('plataforma_operadores').select('user_id').eq('user_id', user.id).maybeSingle(),
  ])
  if (error) return fallo(error.message)
  const filas = (data ?? []) as unknown as Fila[]

  const explicito = clubExplicito(req)
  const activos = filas.filter(tieneAcceso)
  let estado: RespuestaMiembro['estado']
  let fila: Fila | undefined
  if (explicito) {
    fila = filas.find(f => f.club_id === getClubId(req))
    estado = !fila ? 'sin_club' : tieneAcceso(fila) ? 'ok' : 'pendiente'
  } else if (activos.length > 1) {
    estado = 'elegir'
  } else {
    fila = activos[0] ?? filas[0]
    estado = !fila ? 'sin_club' : tieneAcceso(fila) ? 'ok' : 'pendiente'
  }

  let club: RespuestaMiembro['club'] = fila ? { id: fila.club_id, ...fila.clubs } : null
  // Sin perfil en el club del enlace, igual hay que decir cuál es para pedir entrar.
  if (!fila && explicito) {
    const { data: c, error: e } = await admin
      .from('clubs').select('id, slug, nombre').eq('id', getClubId(req)).maybeSingle()
    if (e) return fallo(e.message)
    club = c
  }

  const cuerpo: RespuestaMiembro = {
    estado,
    perfil: fila ? {
      id: fila.id, username: fila.username, role: fila.role, avatar_url: fila.avatar_url,
      baneado: fila.baneado, aprobado: fila.aprobado, uniform: fila.uniform === true,
    } : null,
    club,
    clubes: filas.map(f => ({
      slug: f.clubs.slug,
      nombre: f.clubs.nombre,
      estado: f.baneado ? 'baneado' : tieneAcceso(f) ? 'ok' : 'pendiente',
    })),
    operador: Boolean(op),
  }

  const res = NextResponse.json(cuerpo)
  if (estado === 'ok' && !explicito && club) res.cookies.set(CLUB_COOKIE, club.slug, opcionesCookieClub(req))
  return res
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  if (isRateLimited(`unirse:${user.id}`, 5, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Demasiados intentos. Intenta más tarde.' }, { status: 429 })
  }

  let body: { accion?: unknown; username?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 }) }
  if (body?.accion !== 'unirse') return NextResponse.json({ error: 'Acción no reconocida' }, { status: 400 })
  if (!clubExplicito(req)) {
    return NextResponse.json({ error: 'Abre primero el enlace de tu club.' }, { status: 400 })
  }

  const pedido = typeof body.username === 'string' ? body.username : user.email.split('@')[0]
  const username = pedido.trim().toLowerCase().replace(/[^a-z0-9_]/g, '')
  if (username.length < 3 || username.length > 30) {
    return NextResponse.json(
      { error: 'El usuario debe tener entre 3 y 30 caracteres (letras, números y _).' }, { status: 400 })
  }

  const admin = createAdminClient()
  const clubId = getClubId(req)
  const ip = getClientIp(req)

  const { data: perfil, error } = await admin
    .from('profiles')
    .insert({
      user_id: user.id, club_id: clubId, username, email: user.email,
      role: 'player', aprobado: false, ip_registro: ip === 'unknown' ? null : ip,
    })
    .select('id')
    .single()

  if (error) {
    if (error.code !== '23505') return fallo(error.message)
    // Choca por (user_id, club_id) → ya lo había pedido; si no, es el usuario.
    const { data: ya } = await admin
      .from('profiles').select('id').eq('user_id', user.id).eq('club_id', clubId).maybeSingle()
    if (ya) return NextResponse.json({ ok: true })
    return NextResponse.json({ error: 'Ese usuario ya está en uso en este club. Elige otro.' }, { status: 409 })
  }

  await notifyAdmins(admin, clubId, 'signup', '🙋 Nueva solicitud de acceso', `@${username} solicitó acceso. Revísalo en el panel.`)
  await logActivity({ user_id: perfil.id, username, club_id: clubId, accion: 'registro', detalles: { username } })

  return NextResponse.json({ ok: true })
}
