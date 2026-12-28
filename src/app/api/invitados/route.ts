import { moduloActivoClub, moduloApagado } from '@/lib/modulosServidor'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { miembroActual } from '@/lib/miembro'
import { calcularVentanaPartido } from '@/lib/partidos'
import { isUUID, isSingleLine, isEmail, safeError } from '@/lib/validation'
import { logActivity } from '@/lib/activityLog'
import { notificarInvitadoConfirmado } from '@/lib/invitados'
import { liberarCupos } from '@/lib/cupos'
import { gameNumber } from '@/lib/gameConfig'

export const dynamic = 'force-dynamic'

// POST /api/invitados — agregar un invitado al partido
export async function POST(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  const clubId = yo.club_id

  // Club settings: invitados enabled? + per-player limit (superadmin-configurable)
  const { data: settingRows, error: errSettings } = await admin
    .from('app_settings').select('key, value').eq('club_id', clubId).in('key', ['usar_invitados', 'max_invitados'])
  if (errSettings) return NextResponse.json({ error: 'Error interno. Intenta de nuevo.' }, { status: 500 })
  const settings: Record<string, unknown> = {}
  for (const r of (settingRows ?? []) as { key: string; value: unknown }[]) settings[r.key] = r.value
  if (settings['usar_invitados'] === false) {
    return NextResponse.json({ error: 'El sistema de invitados está desactivado.' }, { status: 403 })
  }
  const MAX_INVITADOS = gameNumber(settings, 'max_invitados')

  // Verify player is approved
  if (!yo.aprobado) return NextResponse.json({ error: 'Tu cuenta aún no ha sido aprobada.' }, { status: 403 })

  let body: { partido_id?: unknown; nombre?: unknown; email?: unknown; guardar?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 }) }

  const { partido_id, nombre, email, guardar } = body
  if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })
  if (!isSingleLine(nombre, 2, 80)) return NextResponse.json({ error: 'Nombre inválido (2 a 80 caracteres, sin saltos de línea)' }, { status: 400 })
  // Email is optional — it exists so the guest can be told directly when they
  // get a spot. Reject a malformed one instead of silently dropping it.
  const emailRaw = typeof email === 'string' ? email.trim().toLowerCase() : ''
  if (emailRaw && !isEmail(emailRaw)) return NextResponse.json({ error: 'Email del invitado inválido' }, { status: 400 })
  const emailInvitado = emailRaw || null

  // Verify inscription window is open
  const { data: partido } = await admin
    .from('partidos')
    .select('id, fecha, hora, hora_apertura, dias_antes_apertura')
    .eq('club_id', clubId)
    .eq('id', partido_id)
    .single()

  if (!partido) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })

  const { abierta } = calcularVentanaPartido(partido)
  if (!abierta) return NextResponse.json({ error: 'Las inscripciones están cerradas' }, { status: 400 })

  // Solo invita quien está inscrito en ESE partido (confirmado o en espera).
  // La pantalla ya escondía el formulario sin inscripción, pero el endpoint no
  // lo revisaba: bastaba con llamarlo directo para meter invitados sin jugar.
  const { data: miInscripcion } = await admin
    .from('inscripciones')
    .select('id')
    .eq('partido_id', partido_id)
    .eq('player_id', yo.id)
    .maybeSingle()
  if (!miInscripcion) {
    return NextResponse.json({ error: 'Para traer un invitado tienes que estar inscrito en el partido.' }, { status: 403 })
  }

  // Check max invitees per player per match
  const { count } = await admin
    .from('invitados')
    .select('id', { count: 'exact', head: true })
    .eq('partido_id', partido_id)
    .eq('player_id', yo.id)

  if ((count ?? 0) >= MAX_INVITADOS) {
    return NextResponse.json({ error: `Máximo ${MAX_INVITADOS} invitados por partido` }, { status: 400 })
  }

  // Assign espera position within invitados queue
  const { data: maxPos } = await admin
    .from('invitados')
    .select('posicion_espera')
    .eq('partido_id', partido_id)
    .order('posicion_espera', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle()

  const posicion = ((maxPos as { posicion_espera: number } | null)?.posicion_espera ?? 0) + 1

  const { data: nuevo, error } = await admin
    .from('invitados')
    .insert({
      club_id: clubId,
      partido_id,
      player_id: yo.id,
      nombre: (nombre as string).trim(),
      email: emailInvitado,
      estado: 'espera',
      posicion_espera: posicion,
    })
    .select('id').single()

  if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

  // Varios a la vez pasan todos el conteo de arriba: sobran los últimos.
  const { data: mios } = await admin.from('invitados').select('id')
    .eq('partido_id', partido_id).eq('player_id', yo.id).order('created_at').order('id')
  if ((mios ?? []).findIndex(i => i.id === nuevo.id) >= MAX_INVITADOS) {
    await admin.from('invitados').delete().eq('id', nuevo.id)
    return NextResponse.json({ error: `Máximo ${MAX_INVITADOS} invitados por partido` }, { status: 400 })
  }

  // Optionally remember this guest for next time. Best-effort: the signup already
  // succeeded, so a failed bookmark must not surface as an error.
  if (guardar === true) {
    await admin.from('invitados_guardados').upsert({
      club_id: clubId,
      player_id: yo.id,
      nombre: (nombre as string).trim(),
      email: emailInvitado,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'player_id,nombre' })
  }

  await logActivity({ club_id: clubId, user_id: yo.id, username: yo.username, accion: 'alta_invitado', detalles: { partido_id, nombre: nombre as string, fecha: (partido as { fecha?: string })?.fecha } })
  return NextResponse.json({ ok: true, mensaje: `${nombre} agregado a lista de espera de invitados.` })
}

// DELETE /api/invitados — eliminar un invitado
export async function DELETE(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  const clubId = yo.club_id

  let body: { invitado_id?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 }) }

  const { invitado_id } = body
  if (!isUUID(invitado_id)) return NextResponse.json({ error: 'invitado_id inválido' }, { status: 400 })

  // Only allow deleting own invitees (scoped to caller's club)
  const { data: inv } = await admin
    .from('invitados')
    .select('id, player_id, partido_id, estado, partidos(fecha, hora)')
    .eq('id', invitado_id)
    .eq('club_id', clubId)
    .single()

  if (!inv) return NextResponse.json({ error: 'Invitado no encontrado' }, { status: 404 })

  // Allow owner OR admin to delete
  const isAdmin = yo.role === 'admin' || yo.role === 'superadmin'
  if (!isAdmin && inv.player_id !== yo.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }

  const partido = (inv as unknown as { partidos: { fecha: string; hora: string | null } | null }).partidos
  if (!isAdmin && partido && new Date() >= calcularVentanaPartido(partido).cierra) {
    return NextResponse.json({ error: 'El partido ya empezó. Avísale a un admin.' }, { status: 400 })
  }

  const { error } = await admin.from('invitados').delete().eq('id', invitado_id).eq('club_id', clubId)
  if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
  if (inv.estado === 'confirmado') await liberarCupos(admin, inv.partido_id, clubId, 1)
  await logActivity({ club_id: clubId, user_id: yo.id, accion: 'baja_invitado', detalles: { invitado_id } })
  return NextResponse.json({ ok: true })
}

// PATCH /api/invitados — admin confirms an invitado + notifies their invitador
export async function PATCH(req: NextRequest) {
  const m = await miembroActual(req, { rol: 'admin' }); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  const clubId = yo.club_id
  if (!(await moduloActivoClub(admin, clubId, 'usar_invitados'))) return moduloApagado()

  let body: { invitado_id?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON inválido' }, { status: 400 }) }

  const { invitado_id } = body
  if (!isUUID(invitado_id)) return NextResponse.json({ error: 'invitado_id inválido' }, { status: 400 })

  // Fetch the invitado + invitador profile + partido info (scoped to admin's club)
  const { data: inv } = await admin
    .from('invitados')
    .select('id, nombre, estado, player_id, partido_id, profiles(username), partidos(fecha, dia_semana)')
    .eq('id', invitado_id as string)
    .eq('club_id', clubId)
    .single()

  if (!inv) return NextResponse.json({ error: 'Invitado no encontrado' }, { status: 404 })
  if (inv.estado === 'confirmado') return NextResponse.json({ error: 'Ya está confirmado' }, { status: 409 })

  // Check cupos: confirmed inscripciones + confirmed invitados must not exceed cupos_total
  const { data: partido } = await admin
    .from('partidos')
    .select('cupos_total')
    .eq('id', inv.partido_id)
    .single()

  const [{ count: confirmedIns }, { count: confirmedInv }] = await Promise.all([
    admin.from('inscripciones').select('id', { count: 'exact', head: true })
      .eq('partido_id', inv.partido_id).eq('estado', 'confirmado'),
    admin.from('invitados').select('id', { count: 'exact', head: true })
      .eq('partido_id', inv.partido_id).eq('estado', 'confirmado'),
  ])

  const totalConfirmados = (confirmedIns ?? 0) + (confirmedInv ?? 0)
  const cupos = (partido as { cupos_total: number } | null)?.cupos_total ?? 14

  if (totalConfirmados >= cupos) {
    return NextResponse.json(
      { error: `No hay cupos disponibles. Partido lleno (${totalConfirmados}/${cupos}).` },
      { status: 400 }
    )
  }

  // Confirm the invitado
  const { error } = await admin
    .from('invitados')
    .update({ estado: 'confirmado', posicion_espera: null })
    .eq('id', invitado_id as string)

  if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

  // Notify: push + email to the inviting player, and the guest themselves if
  // they left an address. Shared with the cron promotion so both paths behave
  // identically and neither can double-send.
  try { await notificarInvitadoConfirmado(admin, invitado_id as string) }
  catch (notifErr) { console.error('[invitados] notificar failed:', notifErr) }

  await logActivity({
    club_id: clubId, user_id: yo.id,
    username: yo.username,
    accion: 'confirmar_invitado',
    detalles: { invitado_id, nombre: inv.nombre, invitador_id: inv.player_id },
  })

  return NextResponse.json({ ok: true, mensaje: `${inv.nombre} confirmado.` })
}
