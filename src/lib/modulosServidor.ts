import { NextResponse } from 'next/server'
import { ajustesDe } from '@/lib/ajustesClub'
import type { createAdminClient } from '@/lib/supabase/admin'
import { moduloActivo, requiereDe, type ModuloKey } from '@/lib/modulos'

type Admin = ReturnType<typeof createAdminClient>

export async function moduloActivoClub(admin: Admin, clubId: string, key: ModuloKey): Promise<boolean> {
  // Sin lectura no se sabe si está apagado, y sin dato significa prendido:
  // ajustesDe lanza el error en vez de suponer.
  return moduloActivo(await ajustesDe(admin, clubId, [key, requiereDe(key)].filter((k): k is ModuloKey => !!k)), key)
}

export function moduloApagado() {
  return NextResponse.json({ error: 'Tu club tiene esta función apagada.', codigo: 'modulo_apagado' }, { status: 403 })
}
