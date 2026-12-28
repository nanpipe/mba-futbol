// El partido para el calendario del celular: .ics en iPhone, Google en el resto.
const TITULO = 'Partido de fútbol'

/** 'YYYYMMDDTHHMMSSZ', de hora de Colombia (UTC−5 todo el año) a UTC. */
const utc = (fecha: string, hora: string, masMin = 0) =>
  new Date(new Date(`${fecha}T${hora.slice(0, 5)}:00-05:00`).getTime() + masMin * 60000)
    .toISOString().replace(/[-:]|\.\d{3}/g, '')

export interface DatosCalendario { fecha: string; hora: string; lugar?: string | null }

export function enlaceCalendario({ fecha, hora, lugar }: DatosCalendario, ios: boolean): string {
  if (ios) return `/api/calendario?${new URLSearchParams({ fecha, hora: hora.slice(0, 5), lugar: lugar ?? '' })}`
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE', text: TITULO, dates: `${utc(fecha, hora)}/${utc(fecha, hora, 60)}`, location: lugar ?? '',
  })}`
}

export function ics({ fecha, hora, lugar }: DatosCalendario): string {
  const inicio = utc(fecha, hora)
  const texto = (lugar ?? '').replace(/[\\;,]/g, c => `\\${c}`)
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//futbolmba//ES', 'BEGIN:VEVENT',
    `UID:${inicio}@futbolmba.com`, `DTSTAMP:${inicio}`, `DTSTART:${inicio}`, `DTEND:${utc(fecha, hora, 60)}`,
    `SUMMARY:${TITULO}`, ...(texto ? [`LOCATION:${texto}`] : []), 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n')
}
