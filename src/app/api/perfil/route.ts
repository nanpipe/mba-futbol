import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { miembroActual } from '@/lib/miembro'
import { safeError, isString, isIntInRange } from '@/lib/validation'
import { logActivity } from '@/lib/activityLog'
import { isPosicion } from '@/lib/posiciones'
import { getClientIp } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

// PATCH /api/perfil — player updates their own profile (username, avatar_url)
export async function PATCH(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const { avatar_url, posicion, posiciones, username, numero } = body
  const clientIp = getClientIp(req)
  const ip = clientIp === 'unknown' ? null : clientIp
  const updates: Record<string, unknown> = {}

  // ── Username ──────────────────────────────────────────────────────────────
  if (username !== undefined) {
    // Check setting — this club's, not whichever club's row comes back first.
    const clubId = yo.club_id
    const { data: unSetting } = await admin
      .from('app_settings').select('value').eq('club_id', clubId).eq('key', 'usuarios_pueden_cambiar_username').maybeSingle()
    const canChange = unSetting !== null && (unSetting as { value: unknown })?.value === true
    if (!canChange) {
      return NextResponse.json({ error: 'El club no permite cambiar el nombre de usuario.' }, { status: 403 })
    }
    if (!isString(username, 3, 30)) {
      return NextResponse.json({ error: 'Username debe tener entre 3 y 30 caracteres.' }, { status: 400 })
    }
    const clean = (username as string).trim().toLowerCase().replace(/[^a-z0-9_]/g, '')
    if (clean.length < 3) {
      return NextResponse.json({ error: 'Username solo puede contener letras, números y guiones bajos.' }, { status: 400 })
    }
    // Check uniqueness
    const { data: existing } = await admin
      .from('profiles').select('id').eq('club_id', clubId).eq('username', clean).maybeSingle()
    if (existing && (existing as { id: string }).id !== yo.id) {
      return NextResponse.json({ error: 'Ese nombre de usuario ya está en uso.' }, { status: 409 })
    }
    updates.username = clean
  }

  // ── Posiciones (hasta 2) ────────────────────────────────────────────────────
  if (posiciones !== undefined) {
    if (!Array.isArray(posiciones) || posiciones.length < 1 || posiciones.length > 2) {
      return NextResponse.json({ error: 'Elige 1 o 2 posiciones.' }, { status: 400 })
    }
    const clean = [...new Set(posiciones)].filter(isPosicion)
    if (clean.length === 0) {
      return NextResponse.json({ error: 'Posición inválida.' }, { status: 400 })
    }
    updates.posiciones = clean
    updates.posicion = clean[0] // back-compat primary
  } else if (posicion !== undefined) {
    if (!isPosicion(posicion)) {
      return NextResponse.json({ error: 'Posición inválida.' }, { status: 400 })
    }
    updates.posicion = posicion
    updates.posiciones = [posicion]
  }

  // ── Número de camiseta (null lo quita) ─────────────────────────────────────
  if (numero !== undefined) {
    if (numero !== null && !(typeof numero === 'number' && isIntInRange(numero, 0, 99))) {
      return NextResponse.json({ error: 'El número va de 0 a 99.' }, { status: 400 })
    }
    updates.numero = numero
  }

  // ── Avatar URL ────────────────────────────────────────────────────────────
  if (avatar_url !== undefined) {
    if (!isString(avatar_url, 1, 2048)) {
      return NextResponse.json({ error: 'URL de avatar inválida.' }, { status: 400 })
    }
    try {
      const parsed = new URL(avatar_url as string)
      // Solo un archivo de la carpeta propia en el bucket de este proyecto. El
      // `%` se rechaza para que no se cuele un `..%2F` que storage sí decodifique.
      const propio = parsed.origin === new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin
        && parsed.pathname.startsWith(`/storage/v1/object/public/avatars/${yo.id}/`)
        && !parsed.pathname.includes('%')
      if (!propio) {
        return NextResponse.json({ error: 'Solo se permiten imágenes de Supabase Storage.' }, { status: 400 })
      }
    } catch {
      return NextResponse.json({ error: 'URL de avatar inválida.' }, { status: 400 })
    }
    updates.avatar_url = avatar_url as string
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'Nada que actualizar.' }, { status: 400 })
  }

  const { error } = await admin.from('profiles').update(updates).eq('id', yo.id).eq('club_id', yo.club_id)
  if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

  await logActivity({
    club_id: yo.club_id,
    user_id: yo.id,
    username: yo.username,
    accion: 'actualizar_perfil',
    detalles: { fields: Object.keys(updates) },
    ip,
  })

  return NextResponse.json({ ok: true, mensaje: 'Perfil actualizado.' })
}
