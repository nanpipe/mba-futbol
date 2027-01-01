import { NextRequest, NextResponse, after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { miembroActual } from '@/lib/miembro'
import { calcularVentanaPartido } from '@/lib/partidos'
import { safeError, isUUID, funcionNoExiste } from '@/lib/validation'
import { logActivity } from '@/lib/activityLog'
import { isRateLimited, getClientIp } from '@/lib/rateLimit'
import { fechaColombia } from '@/lib/promoHora'
import { liberarCupos, renumerarEspera } from '@/lib/cupos'
import { contarConfirmados } from '@/lib/partidoCierre'
import { sincronizarAlineacion } from '@/lib/alineacion'
import { moduloActivoClub } from '@/lib/modulosServidor'
import { cancelarInvitadosDe } from '@/lib/invitados'
import { notifyAdmins } from '@/lib/notifyAdmins'
import { ausenteEn } from '@/lib/ausencia'

export const dynamic = 'force-dynamic'

type InscripcionConUniform = { id: string; player_id: string; profiles: { uniform: boolean } }

// POST /api/inscripciones — inscribirse a un partido
export async function POST(req: NextRequest) {
  // Por IP solo contra avalanchas: en la apertura muchos comparten conexión
  // (el wifi de la oficina, el NAT del operador). Con 20 por hora por IP, la
  // prueba de carga dejó por fuera a 80 de 100 (docs/auditoria-performance.md,
  // punto 3). El tope real va por persona, ya identificada.
  const ip = getClientIp(req)
  if (isRateLimited(`inscripciones-post:${ip}`, 300, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Demasiados intentos. Intenta más tarde.' }, { status: 429 })
  }

  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  if (isRateLimited(`inscripciones-post:${yo.id}`, 20, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Demasiados intentos. Intenta más tarde.' }, { status: 429 })
  }
  const admin = createAdminClient()
  const clubId = yo.club_id

  const { data: profile, error: profileErr } = await admin
    .from('profiles')
    .select('baneado, fecha_liberacion, username, uniform, ausente_desde, ausente_hasta')
    .eq('id', yo.id)
    .single()

  if (profileErr || !profile) return NextResponse.json({ error: 'Error leyendo tu perfil.' }, { status: 500 })

  if (!yo.aprobado) {
    return NextResponse.json({ error: 'Tu cuenta aún no ha sido aprobada por el administrador.' }, { status: 403 })
  }

  // A ban past its release date is over, whether or not the cron has cleared the
  // flag yet — otherwise a late cron run keeps someone locked out unfairly.
  const banVencido = !!profile?.fecha_liberacion && profile.fecha_liberacion <= fechaColombia()
  if (profile?.baneado && !banVencido) {
    const liberacion = profile.fecha_liberacion
      ? new Date(profile.fecha_liberacion + 'T12:00:00').toLocaleDateString('es-CO')
      : 'indefinido'
    return NextResponse.json(
      { error: `Estás suspendido hasta el ${liberacion}. Contacta al admin para más info.` },
      { status: 403 }
    )
  }

  let body: { partido_id?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 }) }

  const { partido_id } = body
  if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })

  const { data: partido } = await admin
    .from('partidos')
    .select('id, cupos_total, fecha, hora, hora_apertura, dias_antes_apertura, equipos_confirmados')
    .eq('club_id', clubId)
    .eq('id', partido_id)
    .single()

  if (!partido) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })

  // Absence waives the no-signup penalty, so it can't double as cover to play:
  // coming back early goes through an admin removing it.
  if (ausenteEn(profile, partido.fecha)) {
    const hasta = new Date(profile.ausente_hasta + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })
    return NextResponse.json(
      { error: `Estás marcado como ausente hasta el ${hasta}. Si ya vas a jugar, pídele a un admin que quite la ausencia.` },
      { status: 403 }
    )
  }

  const ventana = calcularVentanaPartido(partido)
  if (!ventana.abierta) {
    return NextResponse.json({ error: 'Las inscripciones no están abiertas para este partido.' }, { status: 400 })
  }

  // Check not already inscribed
  const { data: yaInscrito, error: checkErr } = await admin
    .from('inscripciones')
    .select('id, estado')
    .eq('partido_id', partido_id)
    .eq('player_id', yo.id)
    .single()

  if (checkErr && checkErr.code !== 'PGRST116') return NextResponse.json({ error: 'Error verificando inscripción.' }, { status: 500 })

  if (yaInscrito) {
    return NextResponse.json(
      { error: `Ya estás inscrito en este partido (${yaInscrito.estado})` },
      { status: 409 }
    )
  }

  const [totalConfirmados, usarUniforme] = await Promise.all([
    contarConfirmados(admin, partido_id),
    moduloActivoClub(admin, clubId, 'usar_uniforme'),
  ])

  const tieneUniforme = usarUniforme ? ((profile as { uniform?: boolean })?.uniform ?? false) : true
  const spotsLibres = totalConfirmados < partido.cupos_total

  // Admin alert → immediate, channel-gated (push on, email off by default).
  // Después de responder: el jugador no espera a que salgan los push a los
  // celulares de los admins (auditoría de performance, punto 6).
  const pushAdmins = async (titulo: string, cuerpo: string) => {
    after(() => notifyAdmins(admin, clubId, 'inscripcion', titulo, cuerpo))
  }

  const dia = partido.fecha
    ? new Date(partido.fecha + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'long', timeZone: 'America/Bogota' })
    : ''

  // ── Uniform priority logic ─────────────────────────────────────────────────
  // Rule: players WITHOUT uniform always go to espera, no exceptions.
  // Uniformed players: confirmed if spots available, can bump non-uniform if full.
  //
  // Con los equipos ya confirmados NO se saca a nadie (2026-11-10). Pasó: a
  // las 6 PM, con la alineación enviada, entró juli9 con uniforme y la
  // prioridad sacó a urresti11, que ya tenía equipo y estaba avisado. Desde la
  // confirmación la lista solo cambia si alguien se sale (y ahí entra el
  // primero de la espera a su lugar, ver lib/alineacion); el que llega tarde
  // va a la espera, con uniforme o sin él.
  const equiposConfirmados = (partido as { equipos_confirmados?: boolean | null }).equipos_confirmados === true

  if (!tieneUniforme) {
    // No uniform → always espera
  } else if (tieneUniforme && spotsLibres) {
    // Uniform + spots free → confirmed
    const { error } = await admin.from('inscripciones').insert({ club_id: clubId, partido_id, player_id: yo.id, estado: 'confirmado' })
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })

    // ── Race reconciliation ──────────────────────────────────────────────────
    // Two simultaneous signups can both pass the capacity check (TOCTOU) and
    // both insert as confirmado. Recount now; if over capacity, demote the
    // LAST confirmado (by created_at, id) — both racers compute the same loser,
    // so exactly one row ends up in espera regardless of interleaving.
    const [{ data: confirmadosNow }, { count: invNow }] = await Promise.all([
      admin.from('inscripciones')
        .select('id, player_id, created_at')
        .eq('partido_id', partido_id)
        .eq('estado', 'confirmado')
        .order('created_at', { ascending: true })
        .order('id', { ascending: true }),
      admin.from('invitados').select('id', { count: 'exact', head: true })
        .eq('partido_id', partido_id).eq('estado', 'confirmado'),
    ])
    const overBy = ((confirmadosNow?.length ?? 0) + (invNow ?? 0)) - partido.cupos_total
    if (overBy > 0 && confirmadosNow && confirmadosNow.length > 0) {
      const losers = confirmadosNow.slice(-overBy)
      for (const loser of losers) {
        const { error: rpcErr } = await admin.rpc('incrementar_posiciones_espera', { p_partido_id: partido_id })
        if (rpcErr) console.error('[inscripciones] race-demote incrementar failed:', rpcErr.message)
        await admin.from('inscripciones').update({ estado: 'espera', posicion_espera: 1 }).eq('id', loser.id).eq('estado', 'confirmado')
      }
      // Varias degradaciones a la vez dejan números repetidos: se ordena de nuevo.
      await renumerarEspera(admin, partido_id, { soloRapido: true })
      const yoDemovido = losers.some(l => l.player_id === yo.id)
      if (yoDemovido) {
        await logActivity({ club_id: clubId, user_id: yo.id, username: profile.username, accion: 'inscripcion', detalles: { partido_id, fecha: partido.fecha, estado: 'espera', razon: 'cupo_lleno_carrera' } })
        await pushAdmins('⏳ Nueva inscripción (espera)', `${profile.username} en lista de espera — ${dia}`)
        return NextResponse.json({ estado: 'espera', posicion_espera: 1 })
      }
    }

    // Con equipos ya armados, el que entra va al más corto.
    await sincronizarAlineacion(admin, partido_id, clubId)
    await logActivity({ club_id: clubId, user_id: yo.id, username: profile.username, accion: 'inscripcion', detalles: { partido_id, fecha: partido.fecha, estado: 'confirmado' } })
    await pushAdmins('✅ Nueva inscripción', `${profile.username} se inscribió (confirmado) — ${dia}`)
    return NextResponse.json({ estado: 'confirmado' })
  } else if (usarUniforme && !equiposConfirmados) {
    // Uniform + full → solo con el módulo prendido: apagado, nadie le quita el cupo a nadie.
    // Try to bump the most-recent non-uniform confirmed player
    const { data: confirmed } = await admin
      .from('inscripciones')
      .select('id, player_id, profiles!player_id(uniform)')
      .eq('partido_id', partido_id)
      .eq('estado', 'confirmado')
      .order('created_at', { ascending: false })

    const toBump = (confirmed as unknown as InscripcionConUniform[])?.find(i => !i.profiles?.uniform)

    if (toBump) {
      // Primero entra, después saca: si la inscripción falla, nadie pierde el cupo.
      const { error } = await admin.from('inscripciones').insert({ club_id: clubId, partido_id, player_id: yo.id, estado: 'confirmado' })
      if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
      const { error: rpcErr } = await admin.rpc('incrementar_posiciones_espera', { p_partido_id: partido_id })
      if (rpcErr) console.error('[inscripciones] incrementar_posiciones_espera failed:', rpcErr.message)
      const { data: salio } = await admin.from('inscripciones').update({ estado: 'espera', posicion_espera: 1 })
        .eq('id', toBump.id).eq('estado', 'confirmado').select('id')
      if (!salio?.length) {
        // Otro con uniforme le ganó ese puesto a la vez: no caben los dos.
        await admin.from('inscripciones').update({ estado: 'espera', posicion_espera: 1 }).eq('partido_id', partido_id).eq('player_id', yo.id)
        await pushAdmins('⏳ Nueva inscripción (espera)', `${profile.username} en lista de espera — ${dia}`)
        return NextResponse.json({ estado: 'espera', posicion_espera: 1 })
      }
      await renumerarEspera(admin, partido_id, { soloRapido: true })
      await logActivity({ club_id: clubId, user_id: yo.id, username: profile.username, accion: 'inscripcion', detalles: { partido_id, fecha: partido.fecha, estado: 'confirmado_prioridad' } })
      await sincronizarAlineacion(admin, partido_id, clubId)
      await logActivity({ club_id: clubId, user_id: toBump.player_id, accion: 'bumped_espera', detalles: { partido_id, fecha: partido.fecha, bumped_by: profile.username } })
      await pushAdmins('✅ Nueva inscripción (uniforme)', `${profile.username} entró confirmado — ${dia}`)
      return NextResponse.json({ estado: 'confirmado', prioridad: true })
    }
    // All confirmed slots taken by uniformed players → fall through to espera
  }

  // Fall-through: go to waiting list
  // Con 20270106 corrida, número e inserción van juntos y con candado: dos que
  // llegan a la vez ya no reciben el mismo puesto. Sin ella, el camino de antes.
  let posicion: number | null = null
  const { data: posAtomica, error: errAtomica } = await admin.rpc('inscribir_en_espera', { p_club_id: clubId, p_partido_id: partido_id, p_player_id: yo.id })
  if (!errAtomica) {
    posicion = posAtomica as number
  } else if (funcionNoExiste(errAtomica)) {
    const { data: pos, error: posErr } = await admin.rpc('siguiente_posicion_espera', { p_partido_id: partido_id })
    if (posErr) console.error('[inscripciones] siguiente_posicion_espera failed:', posErr.message)
    posicion = pos as number | null
    const { error } = await admin.from('inscripciones').insert({
      club_id: clubId, partido_id, player_id: yo.id, estado: 'espera', posicion_espera: posicion
    })
    if (error) return NextResponse.json({ error: safeError(error) }, { status: 500 })
  } else {
    return NextResponse.json({ error: safeError(errAtomica) }, { status: 500 })
  }
  await logActivity({ club_id: clubId, user_id: yo.id, username: profile.username, accion: 'inscripcion', detalles: { partido_id, fecha: partido.fecha, estado: 'espera', posicion_espera: posicion } })
  await pushAdmins('⏳ Nueva inscripción (espera)', `${profile.username} en lista de espera #${posicion} — ${dia}`)
  return NextResponse.json({ estado: 'espera', posicion_espera: posicion, ...(tieneUniforme ? {} : { razon: 'sin_uniforme' }) })
}

// DELETE /api/inscripciones — cancelar inscripción
export async function DELETE(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  const clubId = yo.club_id

  let body: { partido_id?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 }) }

  const { partido_id } = body
  if (!isUUID(partido_id)) return NextResponse.json({ error: 'partido_id inválido' }, { status: 400 })

  const { data: inscripcion } = await admin
    .from('inscripciones')
    .select('id, estado')
    .eq('club_id', clubId)
    .eq('partido_id', partido_id)
    .eq('player_id', yo.id)
    .single()

  if (!inscripcion) return NextResponse.json({ error: 'No estás inscrito en este partido' }, { status: 404 })

  // Fetch info needed for admin notification before deletion
  const { data: partidoInfo } = await admin
    .from('partidos').select('fecha, hora, dia_semana').eq('id', partido_id as string).eq('club_id', clubId).single()
  if (!partidoInfo) return NextResponse.json({ error: 'Partido no encontrado' }, { status: 404 })
  if (new Date() >= calcularVentanaPartido(partidoInfo).cierra) {
    return NextResponse.json({ error: 'El partido ya empezó. Si no jugaste, avísale a un admin.' }, { status: 400 })
  }

  const { error: errBaja } = await admin.from('inscripciones').delete().eq('id', inscripcion.id)
  if (errBaja) return NextResponse.json({ error: safeError(errBaja) }, { status: 500 })

  const username = yo.username || 'Un jugador'
  const dia = (partidoInfo as { dia_semana?: string } | null)?.dia_semana ?? ''
  const estado = inscripcion.estado === 'confirmado' ? 'confirmado' : 'lista de espera'

  // Si se sale el que invita, se van sus invitados: no se puede dejar a un
  // invitado jugando en nombre de alguien que ya no va. Ver lib/invitados.
  const invCancelados = await cancelarInvitadosDe(admin, partido_id as string, yo.id)

  // Un cupo por el jugador (si estaba confirmado) y uno por cada invitado
  // confirmado que se fue con él.
  const cuposLiberados = (inscripcion.estado === 'confirmado' ? 1 : 0) + invCancelados.confirmadosLiberados

  const promovidosNames = cuposLiberados > 0 ? await liberarCupos(admin, partido_id, clubId, cuposLiberados) : []

  // Log synchronously — before return so Vercel doesn't kill it
  await logActivity({
    club_id: clubId, user_id: yo.id,
    username,
    accion: 'baja_partido',
    detalles: { partido_id, estado_previo: inscripcion.estado, dia, invitados_cancelados: invCancelados.nombres },
  })

  // Admin alert → batched into the digest (one summary via cron, not per-baja)
  const promoBody = promovidosNames.length
    ? ` → ${promovidosNames.join(', ')} promovido${promovidosNames.length > 1 ? 's' : ''}`
    : ''
  const invBody = invCancelados.nombres.length
    ? ` · invitado${invCancelados.nombres.length > 1 ? 's' : ''} cancelado${invCancelados.nombres.length > 1 ? 's' : ''}: ${invCancelados.nombres.join(', ')}`
    : ''
  const bajaMsg = `${username} se retiró (${estado})${dia ? ` — ${dia}` : ''}${invBody}${promoBody}`
  after(() => notifyAdmins(admin, clubId, 'baja', '⚠️ Baja en el partido', bajaMsg))

  return NextResponse.json({ ok: true })
}
