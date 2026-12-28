import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendPromovido } from '@/lib/email'
import { sendPush, isDeadPushError } from '@/lib/push'
import { canalesClub } from '@/lib/notifications'
import { verifyInternalSecret } from '@/lib/validation'
import { logActivity } from '@/lib/activityLog'

// POST /api/notify — procesa notificaciones pendientes en la cola
// Only callable internally (server-to-server) via X-Internal-Secret header
export async function POST(req: NextRequest) {
  if (!verifyInternalSecret(req)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const admin = createAdminClient()

  const { data: pendientes } = await admin
    .from('notificaciones_pendientes')
    .select('*')
    .eq('enviado', false)
    .order('created_at', { ascending: true })
    .limit(10)

  if (!pendientes || pendientes.length === 0) {
    return NextResponse.json({ enviados: 0 })
  }

  let enviados = 0

  for (const notif of pendientes) {
    try {
      const fecha = new Date(notif.fecha_partido + 'T12:00:00')
      const diaSemana = fecha.toLocaleDateString('es-CO', { weekday: 'long', timeZone: 'America/Bogota' })
      const fechaFormateada = fecha.toLocaleDateString('es-CO', {
        day: 'numeric', month: 'long', timeZone: 'America/Bogota'
      })

      // Club name for email branding
      const clubId = (notif as Record<string, unknown>).club_id as string | undefined
      let clubNombre = 'el club'
      if (clubId) {
        const { data: clubRow } = await admin.from('clubs').select('nombre').eq('id', clubId).single()
        if ((clubRow as { nombre?: string } | null)?.nombre) clubNombre = (clubRow as { nombre: string }).nombre
      }

      const canales = await canalesClub(admin, notif.club_id, 'promovido')

      // Email
      const emailResult = !canales.email ? { ok: false, id: null, error: 'apagado' } : await sendPromovido({
        email: notif.email,
        username: notif.username,
        fechaPartido: fechaFormateada,
        diaSemana,
        clubNombre,
      })

      // Push — enviar a todas las suscripciones del jugador
      const { data: subs } = await admin
        .from('push_subscriptions')
        .select('endpoint, p256dh, auth, club_id')
        .eq('player_id', notif.player_id)

      let pushEnviados = 0
      for (const sub of canales.push ? subs ?? [] : []) {
        try {
          await sendPush(sub, {
            title: '¡Entraste al partido!',
            body: `Tienes cupo confirmado para el ${diaSemana} ${fechaFormateada}. ¡Nos vemos en la cancha! ⚽`,
            url: '/',
          })
          pushEnviados++
        } catch (pushErr: unknown) {
          // Subscription muerta (VAPID mismatch / expirada) — eliminar
          if (isDeadPushError(pushErr)) {
            await admin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
          } else {
            console.error('[notify] sendPush failed:', pushErr)
          }
        }
      }

      await admin
        .from('notificaciones_pendientes')
        .update({ enviado: true })
        .eq('id', notif.id)

      await logActivity({
        user_id: notif.player_id,
        username: notif.username,
        accion: 'notif_promovido',
        detalles: {
          email: notif.email,
          email_ok: emailResult.ok,
          email_id: emailResult.id ?? null,
          email_error: emailResult.error ?? null,
          push_enviados: pushEnviados,
          fecha_partido: notif.fecha_partido,
        },
      })

      enviados++
    } catch (err) {
      console.error('Error enviando notificación:', notif.id, err)
    }
  }

  return NextResponse.json({ enviados })
}
