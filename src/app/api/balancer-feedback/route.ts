import { moduloActivoClub, moduloApagado } from '@/lib/modulosServidor'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { miembroActual } from '@/lib/miembro'
import { isUUID } from '@/lib/validation'

export const dynamic = 'force-dynamic'

// GET /api/balancer-feedback — fetch all feedback (admin only)
export async function GET(req: NextRequest) {
  const m = await miembroActual(req, { rol: 'admin' }); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  const clubId = yo.club_id
  if (!(await moduloActivoClub(admin, clubId, 'usar_balanceador_ia'))) return moduloApagado()

  const { data } = await admin
    .from('balancer_feedback')
    .select('id, feedback, created_at')
    .eq('club_id', clubId)
    .order('created_at', { ascending: false })
    .limit(50)

  return NextResponse.json({ ok: true, feedback: data ?? [] })
}

// POST /api/balancer-feedback — save new feedback (admin only)
export async function POST(req: NextRequest) {
  const m = await miembroActual(req, { rol: 'admin' }); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  const clubId = yo.club_id
  if (!(await moduloActivoClub(admin, clubId, 'usar_balanceador_ia'))) return moduloApagado()

  let body: { feedback: string }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON inválido' }, { status: 400 }) }

  if (!body.feedback?.trim()) return NextResponse.json({ error: 'Feedback vacío' }, { status: 400 })
  if (body.feedback.trim().length > 1000) return NextResponse.json({ error: 'Feedback muy largo (máx 1000 chars)' }, { status: 400 })

  const { error: fbErr } = await admin.from('balancer_feedback').insert({
    club_id: clubId,
    feedback: body.feedback.trim(),
    admin_id: yo.id,
  })
  if (fbErr) {
    console.error('[balancer-feedback] insert error:', fbErr.message)
    return NextResponse.json({ error: 'Error guardando feedback.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}

// DELETE /api/balancer-feedback — delete a single entry (admin only)
export async function DELETE(req: NextRequest) {
  const m = await miembroActual(req, { rol: 'admin' }); if (!m.ok) return m.res
  const { yo } = m
  const admin = createAdminClient()
  const clubId = yo.club_id
  if (!(await moduloActivoClub(admin, clubId, 'usar_balanceador_ia'))) return moduloApagado()

  let body: { id: string }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON inválido' }, { status: 400 }) }

  if (!isUUID(body.id)) return NextResponse.json({ error: 'id inválido' }, { status: 400 })

  await admin.from('balancer_feedback').delete().eq('id', body.id).eq('club_id', clubId)

  return NextResponse.json({ ok: true })
}
