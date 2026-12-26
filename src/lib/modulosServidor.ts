import { NextResponse } from 'next/server'
import type { createAdminClient } from '@/lib/supabase/admin'
import { moduloActivo, type ModuloKey } from '@/lib/modulos'

type Admin = ReturnType<typeof createAdminClient>

export async function moduloActivoClub(admin: Admin, clubId: string, key: ModuloKey): Promise<boolean> {
  const { data, error } = await admin
    .from('app_settings').select('value').eq('club_id', clubId).eq('key', key).maybeSingle()
  // Sin lectura no se sabe si está apagado, y sin dato significa prendido: mejor fallar.
  if (error) throw new Error(`No se pudo leer el ajuste ${key}: ${error.message}`)
  return moduloActivo({ [key]: (data as { value?: unknown } | null)?.value }, key)
}

export function moduloApagado() {
  return NextResponse.json({ error: 'Tu club tiene esta función apagada.', codigo: 'modulo_apagado' }, { status: 403 })
}
