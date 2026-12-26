import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getClientIp } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

/**
 * POST /api/auth/stamp-registro — sin cuerpo.
 *
 * Sella en el perfil recién creado la IP que pone el proxy, no la que diga el
 * cliente. El club lo pone handle_new_user() a partir del club_slug.
 *
 * Solo escribe sobre el usuario de la sesión, y solo mientras ip_registro siga
 * NULL: eso lo vuelve de un solo uso, así que nadie puede re-sellarse con otra
 * IP más tarde ni pisarle el registro a otro.
 *
 * Si el club exige confirmar el correo, signUp no deja sesión y esta llamada no
 * hace nada: el perfil se queda sin IP. Preferimos un perfil sin IP a uno con
 * una IP inventada: el admin ve el hueco.
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ ok: false, razon: 'sin_sesion' })

  const ip = getClientIp(req)
  if (ip === 'unknown') return NextResponse.json({ ok: true, sellado: false })

  // .is('ip_registro', null) es el candado: la fila solo se deja sellar una vez.
  const { data, error } = await createAdminClient()
    .from('profiles')
    .update({ ip_registro: ip })
    .eq('user_id', user.id)
    .is('ip_registro', null)
    .select('id')

  if (error) {
    console.error('[stamp-registro] update failed:', error.message)
    return NextResponse.json({ ok: false, razon: 'error' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, sellado: Boolean(data?.length) })
}
