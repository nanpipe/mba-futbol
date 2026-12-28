'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { SectionHeader } from '@/components/SectionHeader'
import type { Partido, Player } from '@/types/admin'
import { useClub } from '@/hooks/useClub'
import { Icono, type NombreIcono } from '@/components/Icono'
import { Chip } from '@/components/Chip'

type PushGroup = 'todos' | 'admins' | 'confirmados' | 'espera' | 'todos_partido' | 'individual'

const GRUPOS: { id: PushGroup; icono: NombreIcono; label: string }[] = [
  { id: 'todos',         icono: 'mundo', label: 'Todos' },
  { id: 'admins',        icono: 'escudo', label: 'Admins' },
  { id: 'confirmados',   icono: 'listo', label: 'Confirmados' },
  { id: 'espera',        icono: 'reloj', label: 'Lista de espera' },
  { id: 'todos_partido', icono: 'balon', label: 'Todos del partido' },
  { id: 'individual',    icono: 'persona', label: 'Individual' },
]

interface Props {
  partidos: Partido[]
  players: Player[]
  onFlash: (msg: string) => void
}

export function TabNotifs({ partidos, players, onFlash }: Props) {
  const supabase = createClient()
  const club = useClub()
  const [pushTitle, setPushTitle] = useState('')
  const [pushBody, setPushBody] = useState('')
  const [pushTarget, setPushTarget] = useState('')
  const [pushGroup, setPushGroup] = useState<PushGroup | null>(null)
  const [pushPartidoId, setPushPartidoId] = useState('')
  const [pushSending, setPushSending] = useState(false)

  const aQuien = pushGroup === 'todos' ? 'TODO el club'
    : pushGroup === 'individual' ? (players.find(p => p.id === pushTarget)?.username ?? '')
    : `"${GRUPOS.find(g => g.id === pushGroup)?.label}"`

  const enviarPush = async () => {
    if (!pushGroup || !window.confirm(`¿Mandar este aviso a ${aQuien}?\n\n${pushBody}`)) return
    setPushSending(true)
    const { data: { session } } = await supabase.auth.getSession()
    const payload: Record<string, unknown> = { title: pushTitle || club.nombre, body: pushBody }
    if (pushGroup === 'individual') {
      payload.player_id = pushTarget || undefined
    } else if (pushGroup !== 'todos') {
      payload.group = pushGroup
      if (['confirmados', 'espera', 'todos_partido'].includes(pushGroup ?? '')) {
        payload.partido_id = pushPartidoId || partidos[0]?.id
      }
    }
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session?.access_token ?? ''}`,
      },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    onFlash(data.mensaje ?? `Error: ${data.error ?? 'desconocido'}`)
    if (data.mensaje) { setPushTitle(''); setPushBody(''); setPushGroup(null) }
    setPushSending(false)
  }

  return (
    <div id="tab-notifs" className="fade-in" style={{ display: 'flex', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <SectionHeader title="Escribe el aviso" />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Grupo */}
          <div>
            <label className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', display: 'block', marginBottom: 10 }}>Destinatarios</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {GRUPOS.map(g => (
                <Chip key={g.id} activo={pushGroup === g.id} onClick={() => setPushGroup(g.id)}><Icono n={g.icono} /> {g.label}</Chip>
              ))}
            </div>
          </div>

          {/* Partido selector */}
          {['confirmados', 'espera', 'todos_partido'].includes(pushGroup ?? '') && (
            <div>
              <label className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', display: 'block', marginBottom: 8 }}>Partido</label>
              <select
                value={pushPartidoId || partidos[0]?.id || ''}
                onChange={e => setPushPartidoId(e.target.value)}
                style={{ width: '100%', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', color: 'var(--text)', fontFamily: 'var(--font-ui)', fontSize: 16 }}
              >
                {partidos.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.dia_semana} {new Date(p.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' })}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Individual player */}
          {pushGroup === 'individual' && (
            <div>
              <label className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', display: 'block', marginBottom: 8 }}>Jugador</label>
              <select
                value={pushTarget}
                onChange={e => setPushTarget(e.target.value)}
                style={{ width: '100%', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', color: 'var(--text)', fontFamily: 'var(--font-ui)', fontSize: 16 }}
              >
                <option value="">— Seleccionar jugador —</option>
                {players.filter(p => p.aprobado && !p.baneado).map(p => (
                  <option key={p.id} value={p.id}>{p.username}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', display: 'block', marginBottom: 8 }}>Título</label>
            <input type="text" value={pushTitle} onChange={e => setPushTitle(e.target.value)} placeholder={club.nombre} />
          </div>
          <div>
            <label className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', display: 'block', marginBottom: 8 }}>Mensaje</label>
            <input type="text" value={pushBody} onChange={e => setPushBody(e.target.value)} placeholder="Hay cupo en el partido. ¡Entra a inscribirte!" />
          </div>

          <button
            onClick={enviarPush}
            disabled={pushSending || !pushGroup || !pushBody.trim() || (pushGroup === 'individual' && !pushTarget)}
            className="btn btn-primary"
            style={{ padding: '14px' }}
          >
            {pushSending ? 'Enviando...' : 'Enviar aviso'}
          </button>
        </div>

        <p style={{ marginTop: 24, fontSize: 15, color: 'var(--text-muted)' }}>
          Solo le llega a quien activó los avisos en su celular. Los avisos automáticos se prenden y apagan en Configuración.
        </p>
      </div>
    </div>
  )
}
