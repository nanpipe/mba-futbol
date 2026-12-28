import { NextRequest, NextResponse } from 'next/server'
import { ics } from '@/lib/calendario'
import { isDate, isSingleLine } from '@/lib/validation'

export const dynamic = 'force-dynamic'

/**
 * Sin sesión a propósito: desde la app instalada, iPhone abre el archivo en un
 * navegador que no tiene las cookies. Por eso no consulta la base: solo da
 * formato a la fecha, la hora y la cancha que ya venían en el enlace.
 */
export function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const fecha = q.get('fecha'), hora = q.get('hora') ?? '', lugar = q.get('lugar') ?? ''
  if (!isDate(fecha) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora) || (lugar && !isSingleLine(lugar, 1, 120))) {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })
  }
  return new NextResponse(ics({ fecha, hora, lugar }), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="partido.ics"' },
  })
}
