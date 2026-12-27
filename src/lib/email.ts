import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)
const FROM = process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev'

export const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://futbolmba.com'

/** Enlace a una pantalla de SU club: el middleware convierte /<slug>/ruta en la cookie del club. */
const enlaceClub = (slug: string | null, ruta = '') => `${APP_URL}${slug ? `/${slug}` : ''}${ruta}`

/** Escape user-supplied strings before interpolating into HTML email bodies. */
function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export async function sendPromovido({
  email,
  username,
  fechaPartido,
  diaSemana,
  clubNombre,
}: {
  email: string
  username: string
  fechaPartido: string
  diaSemana: string
  clubNombre: string
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
  const result = await resend.emails.send({
    from: FROM,
    to: email,
    subject: `⚽ ¡Tienes cupo! ${clubNombre}`,
    html: `
      <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
        <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
        <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">
          ¡Entraste al partido, <strong>${esc(username)}</strong>!
        </h1>
        <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 32px 0;">
          Se liberó un cupo y pasaste de la lista de espera al partido del
          <strong style="color: #f0f0f0;">${esc(diaSemana)} ${esc(fechaPartido)}</strong>.
        </p>
        <div style="background: #1a1a1a; border-left: 3px solid #4ade80; padding: 16px 20px; border-radius: 4px; margin-bottom: 32px;">
          <p style="margin: 0; font-size: 14px; color: #4ade80;">Estado: <strong>CONFIRMADO ✓</strong></p>
        </div>
        <p style="color: #666; font-size: 13px; margin: 0;">
          Si no puedes asistir, entra a la app y libera tu cupo para que otro compañero pueda jugar.
        </p>
        <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
        <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
      </div>
    `,
  })
  return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendAperturaEmail({
  email,
  username,
  diaSemana,
  fechaPartido,
  hora,
  lugar,
  clubNombre,
  clubSlug,
}: {
  email: string
  username: string
  diaSemana: string
  fechaPartido: string
  hora: string
  lugar?: string | null
  clubNombre: string
  clubSlug: string | null
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `⚽ ¡Inscripciones abiertas! ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">
            ¡Hola <strong>${esc(username)}</strong>! Ya están abiertas las inscripciones.
          </h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 32px 0;">
            El partido del <strong style="color: #f0f0f0;">${esc(diaSemana)} ${esc(fechaPartido)}</strong> a las
            <strong style="color: #f0f0f0;">${esc(hora)}</strong>${lugar ? ` en <strong style="color: #f0f0f0;">📍 ${esc(lugar)}</strong>` : ''} ya tiene cupos disponibles. ¡Entra y anótate antes de que se llenen!
          </p>
          <div style="background: #1a1a1a; border-left: 3px solid #facc15; padding: 16px 20px; border-radius: 4px; margin-bottom: 32px;">
            <p style="margin: 0; font-size: 14px; color: #facc15;">⚽ Inscripciones ABIERTAS</p>
          </div>
          <a href="${enlaceClub(clubSlug)}"
             style="display: inline-block; background: #facc15; color: #0a0a0a; font-weight: 700; font-size: 14px; letter-spacing: 2px; padding: 12px 28px; border-radius: 4px; text-decoration: none; text-transform: uppercase; margin-bottom: 32px;">
            Ver partido →
          </a>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendAdminAlertEmail({
  email,
  titulo,
  mensaje,
  clubNombre,
  clubSlug,
}: {
  email: string
  titulo: string
  mensaje: string
  clubNombre: string
  clubSlug: string | null
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `${titulo} · ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 24px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.3;">${esc(titulo)}</h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 32px 0;">${esc(mensaje)}</p>
          <a href="${enlaceClub(clubSlug, '/admin')}"
             style="display: inline-block; background: #facc15; color: #0a0a0a; font-weight: 700; font-size: 14px; letter-spacing: 2px; padding: 12px 28px; border-radius: 4px; text-decoration: none; text-transform: uppercase; margin-bottom: 32px;">
            Ir al panel →
          </a>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendRecordatorioEmail({
  email,
  username,
  diaSemana,
  hora,
  lugar,
  clubNombre,
}: {
  email: string
  username: string
  diaSemana: string
  hora: string
  lugar?: string | null
  clubNombre: string
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `⏰ Recordatorio de partido — ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">
            ¡Hoy es día de partido, <strong>${esc(username)}</strong>!
          </h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 32px 0;">
            Hoy <strong style="color: #f0f0f0;">${esc(diaSemana)}</strong> a las
            <strong style="color: #f0f0f0;">${esc(hora)}</strong>${lugar ? ` en <strong style="color: #f0f0f0;">📍 ${esc(lugar)}</strong>` : ''} es el partido. Estás confirmado.
          </p>
          <div style="background: #1a1a1a; border-left: 3px solid #4ade80; padding: 16px 20px; border-radius: 4px; margin-bottom: 32px;">
            <p style="margin: 0; font-size: 14px; color: #4ade80;">Estado: <strong>CONFIRMADO ✓</strong></p>
          </div>
          <p style="color: #aaa; font-size: 14px; line-height: 1.6; margin: 0 0 32px 0;">
            Si no puedes asistir, entra a la app y libera tu cupo para que otro compañero pueda jugar 🙏
          </p>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendTestEmail({
  email,
  clubNombre,
}: {
  email: string
  clubNombre: string
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `✅ Email de prueba — ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">
            Email de prueba ✅
          </h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 32px 0;">
            El sistema de correos está funcionando correctamente. Este es un email de prueba enviado desde el panel de administración.
          </p>
          <div style="background: #1a1a1a; border-left: 3px solid #4ade80; padding: 16px 20px; border-radius: 4px; margin-bottom: 32px;">
            <p style="margin: 0; font-size: 14px; color: #4ade80;">Sistema: <strong>OPERATIVO ✓</strong></p>
          </div>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendEquipoConfirmado({
  email,
  username,
  colorEq,
  compañeros,
  clubNombre,
  clubSlug,
}: {
  email: string
  username: string
  colorEq: string
  compañeros: string[]
  clubNombre: string
  clubSlug: string | null
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  const listHtml = compañeros.length
    ? `<ul style="margin: 0; padding: 0 0 0 18px; color: #aaa; font-size: 14px; line-height: 1.8;">${compañeros.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`
    : '<p style="color:#666;font-size:13px;margin:0;">—</p>'
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `⚽ Equipo ${esc(colorEq)} confirmado — ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">
            ¡Hola <strong>${esc(username)}</strong>! Ya están confirmados los equipos.
          </h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 24px 0;">
            Juegas con el <strong style="color: #f0f0f0;">Equipo ${esc(colorEq)}</strong>.
          </p>
          <div style="background: #1a1a1a; border-left: 3px solid #4ade80; padding: 16px 20px; border-radius: 4px; margin-bottom: 24px;">
            <p style="margin: 0 0 10px 0; font-size: 12px; color: #888; letter-spacing: 2px; text-transform: uppercase;">Tus compañeros</p>
            ${listHtml}
          </div>
          <a href="${enlaceClub(clubSlug)}" style="display: inline-block; background: #facc15; color: #0a0a0a; font-weight: 700; font-size: 14px; letter-spacing: 2px; padding: 12px 28px; border-radius: 4px; text-decoration: none; text-transform: uppercase; margin-bottom: 32px;">
            Ver alineación →
          </a>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendCuposEmail({
  email,
  username,
  diaSemana,
  cuposLibres,
  clubNombre,
}: {
  email: string
  username: string
  diaSemana: string
  cuposLibres: number
  clubNombre: string
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `⚽ Cupos disponibles · ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">
            ¡Hola <strong>${esc(username)}</strong>!
          </h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 32px 0;">
            Hay <strong style="color: #f0f0f0;">${cuposLibres}</strong> cupo${cuposLibres !== 1 ? 's' : ''} para el partido del
            <strong style="color: #f0f0f0;">${esc(diaSemana)}</strong>. Anótate en la app.
          </p>
          <div style="background: #1a1a1a; border-left: 3px solid #facc15; padding: 16px 20px; border-radius: 4px; margin-bottom: 32px;">
            <p style="margin: 0; font-size: 14px; color: #facc15;">⚽ Cupos disponibles</p>
          </div>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendInvitadoConfirmadoEmail({
  email,
  username,
  nombreInvitado,
  fechaStr,
  clubNombre,
}: {
  email: string
  username: string
  nombreInvitado: string
  fechaStr: string
  clubNombre: string
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `✅ Tu invitado entró · ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">
            ¡Hola <strong>${esc(username)}</strong>!
          </h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 32px 0;">
            <strong style="color: #f0f0f0;">${esc(nombreInvitado)}</strong> fue confirmado para
            <strong style="color: #f0f0f0;">${esc(fechaStr)}</strong>. ⚽
          </p>
          <div style="background: #1a1a1a; border-left: 3px solid #4ade80; padding: 16px 20px; border-radius: 4px; margin-bottom: 32px;">
            <p style="margin: 0; font-size: 14px; color: #4ade80;">Invitado: <strong>CONFIRMADO ✓</strong></p>
          </div>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendEvaluacionesEmail({
  email,
  username,
  diaSemana,
  partidoId,
  clubNombre,
  clubSlug,
}: {
  email: string
  username: string
  diaSemana: string
  partidoId: string
  clubNombre: string
  clubSlug: string | null
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `📊 Evalúa el partido · ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">
            ¡Hola <strong>${esc(username)}</strong>!
          </h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 32px 0;">
            Las evaluaciones del partido del <strong style="color: #f0f0f0;">${esc(diaSemana)}</strong> están abiertas. ¡Evalúa a tus compañeros!
          </p>
          <div style="background: #1a1a1a; border-left: 3px solid #818cf8; padding: 16px 20px; border-radius: 4px; margin-bottom: 32px;">
            <p style="margin: 0; font-size: 14px; color: #818cf8;">📊 Evaluaciones ABIERTAS</p>
          </div>
          <a href="${enlaceClub(clubSlug, `/evaluar/${esc(partidoId)}`)}"
             style="display: inline-block; background: #facc15; color: #0a0a0a; font-weight: 700; font-size: 14px; letter-spacing: 2px; padding: 12px 28px; border-radius: 4px; text-decoration: none; text-transform: uppercase; margin-bottom: 32px;">
            Evaluar →
          </a>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendRecordatorioVotarEmail({
  email,
  username,
  diaSemana,
  partidoId,
  clubNombre,
  clubSlug,
  castigo,
}: {
  email: string
  username: string
  diaSemana: string
  partidoId: string
  clubNombre: string
  clubSlug: string | null
  castigo: boolean
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `⏰ Te faltan tus votos del ${diaSemana} · ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">
            <strong>${esc(username)}</strong>, te faltan tus votos
          </h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 24px 0;">
            No has evaluado el partido del <strong style="color: #f0f0f0;">${esc(diaSemana)}</strong>.
            Toma menos de un minuto y es anónimo.
          </p>
          <div style="background: #2d1f00; border-left: 3px solid #facc15; padding: 16px 20px; border-radius: 4px; margin-bottom: 28px;">
            <p style="margin: 0; font-size: 15px; color: #facc15;">⏰ Tienes hasta esta noche a medianoche.</p>
            <p style="margin: 8px 0 0 0; font-size: 13px; color: #aaa;">
              Después de esa hora la votación cierra${castigo ? ' y pierdes 0.02 de puntaje por no haber votado' : ''}.
            </p>
          </div>
          <a href="${enlaceClub(clubSlug, `/evaluar/${esc(partidoId)}`)}"
             style="display: inline-block; background: #facc15; color: #0a0a0a; font-weight: 700; font-size: 14px; letter-spacing: 2px; padding: 12px 28px; border-radius: 4px; text-decoration: none; text-transform: uppercase; margin-bottom: 32px;">
            Votar ahora →
          </a>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendBadgeRemovidoEmail({
  email,
  username,
  badgeNombre,
  badgeEmoji,
  motivo,
  clubNombre,
  clubSlug,
  conPuntaje = true,
}: {
  email: string
  username: string
  badgeNombre: string
  badgeEmoji: string
  motivo?: string | null
  clubNombre: string
  clubSlug: string | null
  conPuntaje?: boolean
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `Se retiró un reconocimiento · ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">
            Hola <strong>${esc(username)}</strong>
          </h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 24px 0;">
            Un administrador retiró el reconocimiento
            <strong style="color: #f0f0f0;">${esc(badgeEmoji)} ${esc(badgeNombre)}</strong>
            de tu perfil.
          </p>
          ${motivo ? `
          <div style="background: #1a1a1a; border-left: 3px solid #facc15; padding: 16px 20px; border-radius: 4px; margin-bottom: 24px;">
            <p style="margin: 0; font-size: 14px; color: #aaa;">Motivo: ${esc(motivo)}</p>
          </div>` : ''}
          <p style="color: #666; font-size: 14px; line-height: 1.6; margin: 0 0 32px 0;">
            ${conPuntaje ? 'Tu rating del partido se recalculó sin él. ' : ''}Si crees que fue un error, escríbele a un admin.
          </p>
          <a href="${enlaceClub(clubSlug, '/perfil')}"
             style="display: inline-block; background: #facc15; color: #0a0a0a; font-weight: 700; font-size: 14px; letter-spacing: 2px; padding: 12px 28px; border-radius: 4px; text-decoration: none; text-transform: uppercase; margin-bottom: 32px;">
            Ver mi perfil →
          </a>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

export async function sendUsernameEmail({
  email,
  username,
  clubNombre,
}: {
  email: string
  username: string
  clubNombre: string
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `\u{1F464} Tu usuario — ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">Tu nombre de usuario</h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 24px 0;">Solicitaste recuperar tu usuario. Aquí está:</p>
          <div style="background: #1a1a1a; border-left: 3px solid #4ade80; padding: 20px 24px; border-radius: 4px; margin-bottom: 32px;">
            <p style="margin: 0; font-size: 22px; color: #f0f0f0; font-family: 'DM Mono', monospace; letter-spacing: 0.05em;">${esc(username)}</p>
          </div>
          <p style="color: #aaa; font-size: 14px; line-height: 1.6; margin: 0 0 32px 0;">Si no solicitaste esto, puedes ignorar este correo.</p>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

/**
 * Sent to the guest themselves (not the player who invited them) once they get
 * a spot. Only fires when the player supplied the guest's email — it's optional.
 */
export async function sendInvitadoEntraEmail({
  email,
  nombreInvitado,
  invitadoPor,
  fechaStr,
  hora,
  lugar,
  clubNombre,
}: {
  email: string
  nombreInvitado: string
  invitadoPor: string
  fechaStr: string
  hora?: string | null
  lugar?: string | null
  clubNombre: string
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const detalles = [
      `<p style="margin: 0 0 6px 0; font-size: 15px; color: #f0f0f0;">📅 ${esc(fechaStr)}</p>`,
      hora ? `<p style="margin: 0 0 6px 0; font-size: 15px; color: #f0f0f0;">🕐 ${esc(hora)}</p>` : '',
      lugar ? `<p style="margin: 0; font-size: 15px; color: #f0f0f0;">📍 ${esc(lugar)}</p>` : '',
    ].join('')

    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `⚽ ¡Tienes cupo para el partido! · ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">
            ¡Hola <strong>${esc(nombreInvitado)}</strong>!
          </h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 28px 0;">
            <strong style="color: #f0f0f0;">${esc(invitadoPor)}</strong> te invitó y ya tienes cupo confirmado. ⚽
          </p>
          <div style="background: #1a1a1a; border-left: 3px solid #4ade80; padding: 16px 20px; border-radius: 4px; margin-bottom: 32px;">
            ${detalles}
          </div>
          <p style="color: #aaa; font-size: 14px; line-height: 1.6; margin: 0 0 32px 0;">
            Si no vas a poder ir, avísale a ${esc(invitadoPor)} para que le den el cupo a alguien más.
          </p>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    return { ok: true, id: (result as { data?: { id?: string } }).data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

/** Enlace para cambiar la contraseña, pedido por el superadmin del club. */
export async function sendRecuperacionEmail({
  email,
  username,
  enlace,
  clubNombre,
}: {
  email: string
  username: string
  enlace: string
  clubNombre: string
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: email,
      subject: `\u{1F511} Cambia tu contraseña — ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">¡Hola <strong>${esc(username)}</strong>!</h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 24px 0;">El administrador te envió este enlace para cambiar tu contraseña.</p>
          <a href="${esc(enlace)}"
             style="display: inline-block; background: #facc15; color: #0a0a0a; font-weight: 700; font-size: 14px; letter-spacing: 2px; padding: 12px 28px; border-radius: 4px; text-decoration: none; text-transform: uppercase; margin-bottom: 32px;">
            Cambiar contraseña →
          </a>
          <p style="color: #aaa; font-size: 14px; line-height: 1.6; margin: 0 0 32px 0;">Si no lo esperabas, puedes ignorar este correo: tu contraseña no cambia.</p>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })
    // Resend no lanza cuando rechaza el envío: devuelve `error`.
    if (result.error) return { ok: false, error: result.error.message }
    return { ok: true, id: result.data?.id }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, error: msg }
  }
}

/** Aviso de cambio de dirección: un correo por persona, todos en una sola llamada (máximo 100). */
export async function sendMudanzaEmails({
  personas,
  clubNombre,
  clubSlug,
  clave,
}: {
  personas: { email: string; username: string }[]
  clubNombre: string
  clubSlug: string | null
  clave: string
}): Promise<{ ok: boolean; error?: string }> {
  const enlace = enlaceClub(clubSlug)
  const visible = enlace.replace('https://', '')
  const pasos = [
    'Borra la app vieja de tu celular.',
    `Abre <strong style="color: #f0f0f0;">${esc(visible)}</strong> en Safari (iPhone) o en Chrome (Android).`,
    'Agrégala a la pantalla de inicio y ábrela desde ahí.',
    'Entra con el mismo usuario y contraseña.',
    'Activa las notificaciones: las de la app vieja ya no llegan.',
  ]
  try {
    const result = await resend.batch.send(personas.map(({ email, username }) => ({
      from: FROM,
      to: email,
      subject: `Nos mudamos a futbolmba.com · ${clubNombre}`,
      html: `
        <div style="font-family: 'Georgia', serif; max-width: 480px; margin: 0 auto; background: #0a0a0a; color: #f0f0f0; padding: 40px 32px; border-radius: 8px;">
          <div style="font-size: 13px; letter-spacing: 4px; text-transform: uppercase; color: #888; margin-bottom: 32px;">${esc(clubNombre)}</div>
          <h1 style="font-size: 28px; font-weight: 400; margin: 0 0 16px 0; line-height: 1.2;">Hola <strong>${esc(username)}</strong>, la app cambió de dirección</h1>
          <p style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 24px 0;">La app vieja ya no funciona. Tu cuenta, tu puntaje y tu historia siguen igual. Para seguir usándola:</p>
          <ol style="color: #aaa; font-size: 16px; line-height: 1.6; margin: 0 0 32px 0; padding-left: 24px;">
            ${pasos.map(p => `<li style="margin-bottom: 8px;">${p}</li>`).join('')}
          </ol>
          <a href="${esc(enlace)}"
             style="display: inline-block; background: #facc15; color: #0a0a0a; font-weight: 700; font-size: 14px; letter-spacing: 2px; padding: 12px 28px; border-radius: 4px; text-decoration: none; text-transform: uppercase; margin-bottom: 32px;">
            Abrir la app nueva →
          </a>
          <hr style="border: none; border-top: 1px solid #222; margin: 32px 0;" />
          <p style="color: #444; font-size: 12px; margin: 0; letter-spacing: 1px;">${esc(clubNombre.toUpperCase())}</p>
        </div>
      `,
    })), { idempotencyKey: clave })
    // Resend no lanza cuando rechaza el envío: devuelve `error`.
    if (result.error) return { ok: false, error: result.error.message }
    return { ok: true }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
