import type { createAdminClient } from '@/lib/supabase/admin'

/**
 * Desde qué fecha cuenta el puntaje actual del club, o null si nunca se ha
 * reiniciado. Lo de antes queda como historia: no se deshace ni se recalcula,
 * porque el número de cada quien ya arrancó de nuevo. Lo escribe el SQL que
 * abre la temporada (20270105_temporada_2027.sql).
 */
export async function temporadaDesde(admin: ReturnType<typeof createAdminClient>, clubId: string): Promise<string | null> {
  const { data, error } = await admin
    .from('app_settings').select('value').eq('club_id', clubId).eq('key', 'temporada_desde').maybeSingle()
  // Sin este dato, un partido viejo movería el puntaje nuevo: mejor fallar.
  if (error) throw new Error(`No se pudo leer la temporada: ${error.message}`)
  const v = (data as { value?: unknown } | null)?.value
  return typeof v === 'string' ? v : null
}
