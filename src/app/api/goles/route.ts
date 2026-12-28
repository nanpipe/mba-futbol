import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { miembroActual } from '@/lib/miembro'
import { moduloActivoClub, moduloApagado } from '@/lib/modulosServidor'
import { fechaColombia } from '@/lib/promoHora'
import { leerTodo } from '@/lib/paginar'

export const dynamic = 'force-dynamic'

// GET /api/goles — goleadores del club en lo que va del año.
export async function GET(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  if (!(await moduloActivoClub(admin, yo.club_id, 'usar_goles'))) return moduloApagado()

  const anio = fechaColombia().slice(0, 4)
  type Fila = {
    player_id: string; goles: number
    partidos: { jugado: boolean | null }
    profiles: { username: string; avatar_url: string | null; aprobado: boolean; baneado: boolean }
  }
  const filas = await leerTodo<Fila>((desde, hasta) =>
    admin.from('goles')
      .select('player_id, goles, partidos!inner(fecha, jugado), profiles!inner(username, avatar_url, aprobado, baneado)')
      .eq('club_id', yo.club_id)
      .gte('partidos.fecha', `${anio}-01-01`)
      .order('partido_id').order('player_id')
      .range(desde, hasta))

  const suma = new Map<string, { id: string; username: string; avatar_url: string | null; goles: number }>()
  for (const f of filas) {
    if (f.partidos.jugado === false || !f.profiles.aprobado || f.profiles.baneado) continue
    const s = suma.get(f.player_id) ?? { id: f.player_id, username: f.profiles.username, avatar_url: f.profiles.avatar_url, goles: 0 }
    s.goles += f.goles
    suma.set(f.player_id, s)
  }
  const lista = [...suma.values()].sort((a, b) => b.goles - a.goles || a.username.localeCompare(b.username))
  const tabla = lista.map(f => ({ ...f, puesto: 1 + lista.filter(o => o.goles > f.goles).length }))
  return NextResponse.json({ ok: true, anio, mi_id: yo.id, tabla })
}
