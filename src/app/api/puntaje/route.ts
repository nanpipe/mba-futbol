import { moduloActivoClub, moduloApagado } from '@/lib/modulosServidor'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { miembroActual } from '@/lib/miembro'
import { getClubBadges } from '@/lib/categorias'
import { getQuorum, getThumbsPaso, getCastigoNoVotar } from '@/lib/reconocimientos'
import { getFaltasGap } from '@/lib/faltas'
import { temporadaDesde } from '@/lib/temporada'
import { conAutomaticos } from '@/lib/goles'
import { esPorGoles } from '@/lib/categorias'
import { STEP, CAP_NORMAL, CAP_MINI, MIN_RATING, MAX_RATING, BASE_RATING } from '@/lib/puntaje'

export const dynamic = 'force-dynamic'

// GET /api/puntaje — las reglas con las que se mueve el rating, para /puntaje.
//
// Los umbrales son configurables por club y viven en `app_settings`, que el
// navegador no lee. Si la pantalla de reglas los trajera escritos a mano, el
// día que el admin suba "pulgares por escalón" de 3 a 4 la pantalla seguiría
// enseñando la regla vieja — y esa pantalla existe justamente para que la gente
// deje de adivinar cómo se calcula su puntaje.
//
// Todo lo que sale de acá ya es público dentro del club (los reconocimientos se
// ven en cada partido, el quórum se explica en la votación). El club sale del
// perfil del usuario, nunca de un parámetro.

export async function GET(req: NextRequest) {
  const m = await miembroActual(req); if (!m.ok) return m.res
  const { yo } = m
  const clubId = yo.club_id
  const admin = createAdminClient()
  if (!(await moduloActivoClub(admin, clubId, 'usar_rating'))) return moduloApagado()

  const temporada = await temporadaDesde(admin, clubId) ?? '1970-01-01'
  const [conGoles, conVotacion] = await Promise.all([moduloActivoClub(admin, clubId, 'usar_goles'), moduloActivoClub(admin, clubId, 'usar_votacion')])

  // La tabla del club y mis últimos diez movimientos (del más viejo al más nuevo).
  const [{ data: perfiles }, { data: eventos }] = await Promise.all([
    admin.from('profiles').select('id, username, avatar_url, numero, habilidad')
      .eq('club_id', clubId).eq('aprobado', true).eq('baneado', false)
      .order('habilidad', { ascending: false }).order('username'),
    admin.from('rating_events').select('delta, rating_after, partidos!inner(fecha)')
      .eq('club_id', clubId).eq('player_id', yo.id).gte('partidos.fecha', temporada),
  ])
  const filas = ((perfiles ?? []) as { id: string; username: string; avatar_url: string | null; numero: number | null; habilidad: number | null }[])
    .map(p => ({ id: p.id, username: p.username, avatar_url: p.avatar_url, numero: p.numero, puntaje: p.habilidad ?? BASE_RATING }))
  // Quien va empatado comparte puesto: 1, 2, 2, 4.
  const tabla = filas.map(f => ({ ...f, puesto: 1 + filas.filter(o => o.puntaje > f.puntaje).length }))
  const mios = ((eventos ?? []) as unknown as { delta: number | string; rating_after: number | string; partidos: { fecha: string } }[])
    // Por fecha del partido: tras un recálculo todos los eventos se escribieron a la vez.
    .sort((a, b) => a.partidos.fecha.localeCompare(b.partidos.fecha)).slice(-10)
    .map(e => ({ delta: Number(e.delta), puntaje: Number(e.rating_after) }))

  const [badges, thumbsPaso, faltasGap, castigo, quorum] = await Promise.all([
    getClubBadges(admin, clubId),
    getThumbsPaso(admin, clubId),
    getFaltasGap(admin, clubId),
    getCastigoNoVotar(admin, clubId),
    getQuorum(admin, clubId),
  ])

  return NextResponse.json({
    ok: true,
    reglas: {
      step: STEP,
      capNormal: CAP_NORMAL,
      capMini: CAP_MINI,
      minRating: MIN_RATING,
      maxRating: MAX_RATING,
      baseRating: BASE_RATING,
      thumbsPaso,
      faltasGap,
    },
    castigo: { ...castigo, activo: castigo.activo && conVotacion },
    quorum,
    // Solo los que mueven el puntaje: un reconocimiento neutral no entra en la
    // cuenta y ponerlo en el simulador haría creer que sí.
    badges: (conGoles ? conAutomaticos(badges) : badges).filter(b => b.signo !== 'neutral' && (conVotacion || (conGoles && esPorGoles(b.id)))),
    mi_puntaje: filas.find(f => f.id === yo.id)?.puntaje ?? BASE_RATING,
    mi_id: yo.id,
    tabla,
    mios,
  })
}
