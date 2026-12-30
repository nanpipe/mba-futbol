import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { miembroActual } from '@/lib/miembro'
import { temporadasDeJugador } from '@/lib/temporadas'

export const dynamic = 'force-dynamic'

// GET /api/perfil/temporadas — mis números año por año y el histórico.
// Solo los propios: la persona sale de la sesión, nunca de un parámetro.
export async function GET(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  const t = await temporadasDeJugador(admin, yo.club_id, yo.id, yo.username)
  return NextResponse.json({ ok: true, ...t })
}
