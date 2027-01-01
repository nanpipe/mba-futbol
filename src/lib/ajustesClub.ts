import type { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>

// ── Ajustes del club, leídos una vez por petición ───────────────────────────
//
// Antes cada ayudante (moduloActivoClub, getFaltasGap, getQuorum, temporada,
// badges…) hacía su propia consulta a `app_settings`: /api/puntaje llegaba a 10
// consultas iguales en la misma petición (docs/auditoria-performance.md, punto 5).
//
// La memoria va colgada del cliente de Supabase: cada petición crea el suyo con
// createAdminClient(), así que dura exactamente una petición y nunca sirve un
// ajuste viejo a otra. La fila entera del club son unas decenas de claves.
//
// Si la misma petición guarda un ajuste, tiene que llamar olvidarAjustes()
// después; si no, lo que lea a continuación sería lo de antes de guardar.

const memoria = new WeakMap<Admin, Map<string, Promise<Map<string, unknown>>>>()

export function ajustesClub(admin: Admin, clubId: string): Promise<Map<string, unknown>> {
  let porClub = memoria.get(admin)
  if (!porClub) { porClub = new Map(); memoria.set(admin, porClub) }
  let p = porClub.get(clubId)
  if (!p) {
    p = (async () => {
      const { data, error } = await admin.from('app_settings').select('key, value').eq('club_id', clubId)
      if (error) throw new Error(`No se pudieron leer los ajustes del club: ${error.message}`)
      return new Map(((data ?? []) as { key: string; value: unknown }[]).map(r => [r.key, r.value]))
    })()
    // Un error no se queda guardado: el siguiente intento vuelve a consultar.
    p.catch(() => porClub!.delete(clubId))
    porClub.set(clubId, p)
  }
  return p
}

/** Lo mismo, como objeto, solo con las claves pedidas (las que no existen no aparecen). */
export async function ajustesDe(admin: Admin, clubId: string, claves: readonly string[]): Promise<Record<string, unknown>> {
  const todos = await ajustesClub(admin, clubId)
  const out: Record<string, unknown> = {}
  for (const k of claves) if (todos.has(k)) out[k] = todos.get(k)
  return out
}

/** Un ajuste, o undefined si el club no lo tiene. */
export async function ajuste(admin: Admin, clubId: string, clave: string): Promise<unknown> {
  return (await ajustesClub(admin, clubId)).get(clave)
}

/** Después de guardar un ajuste en la misma petición. */
export function olvidarAjustes(admin: Admin, clubId?: string) {
  if (clubId) memoria.get(admin)?.delete(clubId)
  else memoria.delete(admin)
}
