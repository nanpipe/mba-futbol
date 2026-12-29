import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { miembroActual } from '@/lib/miembro'
import { moduloActivoClub, moduloApagado } from '@/lib/modulosServidor'
import { fechaColombia } from '@/lib/promoHora'
import { leerTodo } from '@/lib/paginar'

export const dynamic = 'force-dynamic'

// GET /api/goles — goleadores y asistidores del club en lo que va del año.
export async function GET(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  if (!(await moduloActivoClub(admin, yo.club_id, 'usar_goles'))) return moduloApagado()

  const anio = fechaColombia().slice(0, 4)
  type Fila = {
    player_id: string; goles: number; asistencias: number
    partidos: { jugado: boolean | null }
    profiles: { username: string; avatar_url: string | null; numero: number | null; aprobado: boolean; baneado: boolean }
  }
  const filas = await leerTodo<Fila>((desde, hasta) =>
    admin.from('goles')
      .select('player_id, goles, asistencias, partidos!inner(fecha, jugado), profiles!inner(username, avatar_url, numero, aprobado, baneado)')
      .eq('club_id', yo.club_id)
      .gte('partidos.fecha', `${anio}-01-01`)
      .order('partido_id').order('player_id')
      .range(desde, hasta))

  const suma = new Map<string, { id: string; username: string; avatar_url: string | null; numero: number | null; goles: number; asistencias: number }>()
  for (const f of filas) {
    if (f.partidos.jugado === false || !f.profiles.aprobado || f.profiles.baneado) continue
    const s = suma.get(f.player_id) ?? { id: f.player_id, username: f.profiles.username, avatar_url: f.profiles.avatar_url, numero: f.profiles.numero, goles: 0, asistencias: 0 }
    s.goles += f.goles
    s.asistencias += f.asistencias
    suma.set(f.player_id, s)
  }
  const tabla = (campo: 'goles' | 'asistencias') => {
    const lista = [...suma.values()].filter(f => f[campo] > 0).sort((a, b) => b[campo] - a[campo] || a.username.localeCompare(b.username))
    return lista.map(f => ({ ...f, puesto: 1 + lista.filter(o => o[campo] > f[campo]).length }))
  }
  return NextResponse.json({ ok: true, anio, mi_id: yo.id, tabla: tabla('goles'), asistidores: tabla('asistencias') })
}
