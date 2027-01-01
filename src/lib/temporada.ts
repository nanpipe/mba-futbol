import type { createAdminClient } from '@/lib/supabase/admin'
import { ajuste } from '@/lib/ajustesClub'

/**
 * Desde qué fecha cuenta el puntaje actual del club, o null si nunca se ha
 * reiniciado. Lo de antes queda como historia: no se deshace ni se recalcula,
 * porque el número de cada quien ya arrancó de nuevo. Lo escribe el SQL que
 * abre la temporada (20270105_temporada_2027.sql).
 */
export async function temporadaDesde(admin: ReturnType<typeof createAdminClient>, clubId: string): Promise<string | null> {
  // Sin este dato, un partido viejo movería el puntaje nuevo: si la lectura
  // falla, ajuste() lanza el error en vez de suponer.
  const v = await ajuste(admin, clubId, 'temporada_desde')
  return typeof v === 'string' ? v : null
}
