import type { createAdminClient } from '@/lib/supabase/admin'
import { internalFetch } from '@/lib/internalFetch'
import { sincronizarAlineacion } from '@/lib/alineacion'
import { contarConfirmados } from '@/lib/partidoCierre'
import { calcularVentanaPartido } from '@/lib/partidos'
import { ausenteEn, type Ausencia } from '@/lib/ausencia'

type Admin = ReturnType<typeof createAdminClient>

type EnEspera = { id: string; player_id: string; profiles: ({ email: string; username: string } & Ausencia) | null }

/**
 * Alguien salió y dejó `liberados` cupos: suben los primeros de la espera, se
 * les avisa y los equipos quedan al día. Devuelve quiénes subieron.
 *
 * Si el partido ya empezó no sube nadie ni se avisa: es una corrección.
 * Nunca lanza: la baja ya se hizo y no puede fallar por esto.
 */
export async function liberarCupos(admin: Admin, partidoId: string, clubId: string, liberados: number): Promise<string[]> {
  const subieron: string[] = []
  let empezado = false
  try {
    const { data: partido, error } = await admin
      .from('partidos').select('fecha, hora, cupos_total').eq('id', partidoId).eq('club_id', clubId).single()
    if (error || !partido) throw new Error(error?.message ?? 'partido no encontrado')
    const p = partido as { fecha: string; hora: string | null; cupos_total: number }
    empezado = new Date() >= calcularVentanaPartido(p).cierra

    if (!empezado && liberados > 0) {
      let faltan = Math.min(liberados, p.cupos_total - await contarConfirmados(admin, partidoId))
      const { data: cola, error: errCola } = await admin
        .from('inscripciones')
        .select('id, player_id, profiles!player_id(email, username, ausente_desde, ausente_hasta)')
        .eq('partido_id', partidoId).eq('estado', 'espera')
        .order('posicion_espera', { ascending: true, nullsFirst: false })
      if (errCola) throw new Error(errCola.message)

      for (const i of (cola ?? []) as unknown as EnEspera[]) {
        if (faltan <= 0) break
        if (!i.profiles || ausenteEn(i.profiles, p.fecha)) continue
        // Condicionado a que siga en espera: dos bajas a la vez no suben al mismo.
        const { data: fila } = await admin.from('inscripciones')
          .update({ estado: 'confirmado', posicion_espera: null })
          .eq('id', i.id).eq('estado', 'espera').select('id')
        if (!fila?.length) continue
        faltan--
        subieron.push(i.profiles.username)
        await admin.from('notificaciones_pendientes').insert({
          club_id: clubId, player_id: i.player_id, email: i.profiles.email, username: i.profiles.username,
          partido_id: partidoId, fecha_partido: p.fecha, tipo: 'promovido',
        })
      }
      if (subieron.length) {
        await renumerarEspera(admin, partidoId)
        await internalFetch('/api/notify', { method: 'POST' }).catch(() => {})   // si falla, lo manda el cron
      }
    }
  } catch (e) {
    console.error('[cupos] liberarCupos:', partidoId, e)
  }
  await sincronizarAlineacion(admin, partidoId, clubId, { silencio: empezado })
  return subieron
}

/** Deja la espera en 1, 2, 3… */
export async function renumerarEspera(admin: Admin, partidoId: string) {
  const { data } = await admin
    .from('inscripciones').select('id').eq('partido_id', partidoId).eq('estado', 'espera')
    .order('posicion_espera', { ascending: true, nullsFirst: false })
  for (const [i, e] of ((data ?? []) as { id: string }[]).entries()) {
    await admin.from('inscripciones').update({ posicion_espera: i + 1 }).eq('id', e.id)
  }
}
