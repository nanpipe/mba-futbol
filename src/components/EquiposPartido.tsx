'use client'

import { useRef, useState } from 'react'
import { useDeslizar } from '@/hooks/useDeslizar'
import { Cancha, cabenLosDos, type EquipoCancha } from '@/components/Cancha'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { CamisetaEquipo } from '@/components/Icono'
import { Segmentado } from '@/components/Segmentado'
import { titularesDe } from '@/lib/formacion'
import { nombreColor } from '@/lib/planAlineacion'

/** Los equipos como los ve un jugador: cancha, banca y su lugar en ellos. */
export function EquiposPartido({ equipos, yoId, borrador }: {
  equipos: (EquipoCancha & { id: string })[]
  yoId: string
  borrador: boolean
}) {
  const raiz = useRef<HTMLDivElement>(null)
  useDeslizar(raiz)
  const mio = equipos.find(e => e.jugadores.some(j => j.id === yoId))
  const [verId, setVerId] = useState((mio ?? equipos[0]).id)
  const conCancha = equipos.every(e => titularesDe(e.formacion) > 0)
  const juntos = conCancha && cabenLosDos(equipos)
  // De a uno, el elegido; si se rearmaron los equipos, su id ya no existe.
  const visibles = juntos ? equipos : [equipos.find(e => e.id === verId) ?? equipos[0]]

  const lugar = () => {
    if (!mio) return null
    const color = nombreColor(mio.color)
    if (!conCancha) return `Juegas en ${color}`
    const i = mio.jugadores.findIndex(j => j.id === yoId), t = titularesDe(mio.formacion)
    if (i === 0) return mio.portero_fijo ? `Vas al arco de ${color}` : `Arrancas en el arco de ${color}`
    return i < t ? `Eres titular en ${color}` : `Empiezas en la banca de ${color} y entras ${i - t + 1}.º`
  }

  return (
    <div ref={raiz} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sube">
        <h1 className="titulo">{lugar() ?? 'Los equipos'}</h1>
        {borrador && <div style={{ color: 'var(--text-muted)', marginTop: 6 }}>Es un borrador: puede cambiar hasta que un admin lo confirme.</div>}
      </div>

      {conCancha && !juntos && (
        <Segmentado label="Equipo" opciones={equipos.map(e => [e.id, nombreColor(e.color)] as const)} valor={visibles[0].id} onChange={setVerId} />
      )}
      {conCancha && <Cancha equipos={visibles} yoId={yoId} />}

      <div style={{ display: 'grid', gridTemplateColumns: juntos ? 'repeat(2, minmax(0, 1fr))' : '1fr', gap: 20 }}>
        {(conCancha ? visibles : equipos).map(e => {
          const t = titularesDe(e.formacion)
          const lista = e.jugadores.slice(t)
          return (
            <div key={e.id}>
              <h2 className="subtitulo" style={{ marginBottom: 6 }}><CamisetaEquipo color={e.color} /> {conCancha ? `Banca de ${nombreColor(e.color)}` : nombreColor(e.color)}</h2>
              {lista.length === 0 && <div style={{ color: 'var(--text-muted)', fontSize: 15 }}>{conCancha ? 'Sin suplentes: juegan todos.' : 'Todavía sin jugadores.'}</div>}
              {lista.map((j, i) => (
                <div key={j.id} data-ficha={j.id} className="fila" style={j.id === yoId ? { color: 'var(--primary)' } : undefined}>
                  <PlayerAvatar url={j.avatar_url} username={j.username} numero={j.numero} size={32} />
                  <span style={{ flex: 1, minWidth: 0, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.id === yoId ? 'Tú' : j.username}</span>
                  {conCancha && <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>{i + 1}.º</span>}
                </div>
              ))}
              {conCancha && !e.portero_fijo && e.jugadores.length > 1 && (
                <details>
                  <summary className="fila" style={{ fontSize: 15 }}>Turnos en el arco</summary>
                  <ol style={{ margin: '8px 0', paddingLeft: 24, color: 'var(--text-muted)', fontSize: 15, lineHeight: 1.7 }}>
                    {e.jugadores.map(j => <li key={j.id}>{j.id === yoId ? 'Tú' : j.username}</li>)}
                  </ol>
                </details>
              )}
            </div>
          )
        })}
      </div>
      {!mio && <div style={{ color: 'var(--text-muted)' }}>No estás en ningún equipo.</div>}
    </div>
  )
}
