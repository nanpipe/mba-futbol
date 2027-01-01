import { NextRequest, NextResponse } from 'next/server'
import { olvidarAjustes } from '@/lib/ajustesClub'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logActivity } from '@/lib/activityLog'
import { leerTodo } from '@/lib/paginar'
import { AJUSTES_CLUB_NUEVO } from '@/lib/modulos'
import { isRateLimited } from '@/lib/rateLimit'
import { slugValido } from '@/lib/slugs'
import { isSingleLine, isString, isUUID } from '@/lib/validation'

// El operador de la plataforma crea clubes y nombra su primer superadmin. No ve
// datos de jugadores: de cada club solo salen sus datos propios y un conteo.
export const dynamic = 'force-dynamic'

const no = (status: number, error: string) => NextResponse.json({ error }, { status })
const fallo = (msg: string) => {
  console.error('[plataforma]', msg)
  return no(500, 'Error interno. Intenta de nuevo.')
}

/** Devuelve la respuesta de rechazo, o null si la sesión es de un operador. */
async function rechazo(): Promise<NextResponse | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return no(401, 'No autenticado')
  if (isRateLimited(`plataforma:${user.id}`, 60, 60 * 1000)) {
    return no(429, 'Demasiados intentos. Intenta más tarde.')
  }
  const { data, error } = await createAdminClient()
    .from('plataforma_operadores').select('user_id').eq('user_id', user.id).maybeSingle()
  if (error) return fallo(error.message)
  return data ? null : no(403, 'Sin permisos')
}

export async function GET() {
  const r = await rechazo(); if (r) return r
  const admin = createAdminClient()

  const { data: clubes, error } = await admin
    .from('clubs').select('id, nombre, slug, ciudad, created_at').order('created_at')
  if (error) return fallo(error.message)

  let errPerfiles: unknown = null
  const perfiles = await leerTodo<{ club_id: string; role: string; aprobado: boolean }>(async (d, h) => {
    const res = await admin.from('profiles').select('club_id, role, aprobado').order('id').range(d, h)
    if (res.error) errPerfiles = res.error
    return res
  })
  // Un conteo a medias diría que un club no tiene superadmin.
  if (errPerfiles) return fallo('profiles')

  return NextResponse.json({
    clubes: (clubes ?? []).map(c => {
      const suyos = perfiles.filter(p => p.club_id === c.id)
      return {
        ...c,
        aprobados: suyos.filter(p => p.aprobado).length,
        tiene_superadmin: suyos.some(p => p.role === 'superadmin'),
      }
    }),
  })
}

export async function POST(req: NextRequest) {
  const r = await rechazo(); if (r) return r
  let body: Record<string, unknown>
  try { body = (await req.json()) ?? {} } catch { return no(400, 'Cuerpo inválido') }
  const admin = createAdminClient()

  if (body.accion === 'crear_club') {
    const { nombre, ciudad } = body
    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : ''
    if (!isSingleLine(nombre, 1, 40)) return no(400, 'El nombre debe tener entre 1 y 40 caracteres, en una línea.')
    if (!slugValido(slug)) return no(400, 'Enlace inválido: 2 a 30 letras, números o guiones, y que no sea una pantalla de la app.')
    if (ciudad && !isSingleLine(ciudad, 1, 60)) return no(400, 'Ciudad inválida.')

    const { data: club, error } = await admin
      .from('clubs')
      .insert({ nombre: nombre.trim(), slug, ciudad: isString(ciudad) ? ciudad.trim() : null })
      .select('id')
      .single()
    if (error) return error.code === '23505' ? no(409, 'Ese enlace ya está en uso') : fallo(error.message)

    const ajustes = Object.entries(AJUSTES_CLUB_NUEVO).map(([key, value]) => ({ club_id: club.id, key, value }))
    if (ajustes.length) {
      const { error: errAjustes } = await admin.from('app_settings').insert(ajustes)
      olvidarAjustes(admin, club.id)
      if (errAjustes) {
        // Sin sus ajustes el club nacería con todos los módulos por defecto: mejor no dejarlo.
        const { error: errBorrar } = await admin.from('clubs').delete().eq('id', club.id)
        if (errBorrar) console.error('[plataforma] quedó un club a medias', club.id, errBorrar.message)
        return fallo(errAjustes.message)
      }
    }

    // user_id null: el operador no tiene perfil en este club.
    await logActivity({ club_id: club.id, user_id: null, username: 'operador', accion: 'crear_club', detalles: { slug } })
    return NextResponse.json({ ok: true, id: club.id, slug })
  }

  if (body.accion === 'nombrar_superadmin') {
    const { club_id } = body
    const username = typeof body.username === 'string' ? body.username.trim().replace(/^@/, '').toLowerCase() : ''
    if (!isUUID(club_id)) return no(400, 'club_id inválido')
    if (!isString(username, 1, 64)) return no(400, 'Escribe el usuario.')

    const superadmins = () => admin.from('profiles').select('id').eq('club_id', club_id).eq('role', 'superadmin')
    const OCUPADO = 'Este club ya tiene superadmin.'

    const { data: ya, error: errYa } = await superadmins()
    if (errYa) return fallo(errYa.message)
    // El operador no puede meterse a un club en marcha.
    if (ya?.length) return no(409, OCUPADO)

    const { data: perfil, error: errPerfil } = await admin
      .from('profiles').select('id, role, aprobado').eq('club_id', club_id).eq('username', username).maybeSingle()
    if (errPerfil) return fallo(errPerfil.message)
    if (!perfil) return no(404, 'No hay nadie con ese usuario en este club. Primero debe registrarse en el enlace.')

    const { data: cambiado, error } = await admin
      .from('profiles').update({ role: 'superadmin', aprobado: true })
      .eq('id', perfil.id).eq('club_id', club_id).neq('role', 'superadmin').select('id')
    if (error) return fallo(error.message)
    if (!cambiado?.length) return no(409, OCUPADO)

    // Dos clics con usuarios distintos pasan ambos la primera comprobación. Sin un
    // índice único, se mira otra vez y se deshace lo propio: queda uno o ninguno.
    const { data: despues, error: errDespues } = await superadmins()
    if (errDespues || despues?.length !== 1) {
      const { error: errDeshacer } = await admin.from('profiles')
        .update({ role: perfil.role, aprobado: perfil.aprobado }).eq('id', perfil.id).eq('club_id', club_id)
      if (errDeshacer) console.error('[plataforma] no se pudo deshacer', perfil.id, errDeshacer.message)
      return errDespues ? fallo(errDespues.message) : no(409, 'Se nombraron dos a la vez. Intenta de nuevo.')
    }

    await logActivity({ club_id, user_id: null, username: 'operador', accion: 'nombrar_superadmin', detalles: { player_id: perfil.id, username } })
    return NextResponse.json({ ok: true })
  }

  return no(400, 'Acción no reconocida')
}
