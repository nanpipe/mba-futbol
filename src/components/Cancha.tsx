'use client'

import { PlayerAvatar } from '@/components/PlayerAvatar'
import { lineasDe, titularesDe, ubicar } from '@/lib/formacion'
import type { JugadorEquipo } from '@/types/admin'
import { COLORES_CAMISETA, esColorCamiseta } from '@/lib/camiseta'

export interface EquipoCancha {
  color: string
  formacion: string | null
  portero_fijo: boolean
  /** En orden: arquero, líneas de atrás hacia adelante y banca. */
  jugadores: JugadorEquipo[]
}

const RAYAS_UNO = 'M12 12H346V528H12ZM84 528V424H274V528M134 528V484H224V528M121 12a58 66 0 0 0 116 0'
const RAYAS_DOS = 'M12 12H346V528H12ZM12 270H346M104 12V68H254V12M104 528V472H254V528M133 270a46 46 0 1 0 92 0a46 46 0 1 0-92 0'

/** Los dos equipos caben enfrentados hasta 7 por lado; más, de a uno. */
export const cabenLosDos = (equipos: EquipoCancha[]) =>
  equipos.length === 2 && equipos.every(e => titularesDe(e.formacion) <= 7 && (lineasDe(e.formacion)?.length ?? 9) <= 3)

/** Los titulares dibujados en su puesto. Con dos equipos, el primero va arriba. */
export function Cancha({ equipos, yoId, elegido, onTocar }: {
  equipos: EquipoCancha[]
  yoId?: string
  elegido?: string | null
  onTocar?: (id: string) => void
}) {
  const uno = equipos.length === 1
  const alto = uno ? 460 : 540
  return (
    <div data-cancha style={{ position: 'relative', height: alto, borderRadius: 26, background: 'var(--bg-card)' }}>
      <svg aria-hidden viewBox="0 0 358 540" preserveAspectRatio="none" fill="none" stroke="var(--border-light)" strokeWidth="2" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <path className="traza" pathLength={1} d={uno ? RAYAS_UNO : RAYAS_DOS} />
      </svg>
      {equipos.flatMap((e, nEquipo) => {
        const lineas = [1, ...(lineasDe(e.formacion) ?? [])]
        const arriba = !uno && nEquipo === 0
        const paso = (uno ? alto - 90 : 188) / (lineas.length - 1)
        const puestos = ubicar(e.jugadores, e.formacion, e.portero_fijo)
        let n = -1
        return lineas.flatMap((cuantos, l) => Array.from({ length: cuantos }, (_, k) => {
          n++
          const j = puestos[n]
          const y = arriba ? 10 + l * paso : alto - 76 - l * paso
          const caja: React.CSSProperties = {
            position: 'absolute', top: y, left: `${((k + 0.5) / cuantos) * 100}%`, translate: '-50% 0',
            width: `min(88px, ${100 / cuantos}%)`, padding: 0, border: 0, background: 'transparent', color: 'var(--text)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, fontSize: 13, fontWeight: 600,
          }
          const nombre = <span style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0 2px' }}>{j ? (j.id === yoId ? 'Tú' : j.username) : 'Falta'}</span>
          if (!j) return (
            <div key={`${e.color}-${n}`} data-ficha={`${e.color}-${n}`} style={{ ...caja, color: 'var(--text-dim)' }}>
              <span style={{ width: 44, height: 44, borderRadius: 22, border: '2px dashed var(--border-light)' }} />{nombre}
            </div>
          )
          const resalta = j.id === elegido || j.id === yoId
          const ficha = <>
            <span data-agarre={onTocar ? '' : undefined} style={{ borderRadius: '50%', padding: 3, transition: 'background 0.25s', background: resalta ? 'var(--primary)' : esColorCamiseta(e.color) ? COLORES_CAMISETA[e.color] : 'var(--border)', boxShadow: j.id === elegido ? '0 0 0 5px var(--primary)' : e.color === 'negro' && !resalta ? '0 0 0 1px var(--text-muted)' : undefined }}>
              <PlayerAvatar url={j.avatar_url} username={j.username} numero={j.numero} size={38} borderColor="transparent" />
            </span>
            {nombre}
          </>
          return onTocar
            ? <button key={j.id} data-ficha={j.id} data-arrastra={j.id} data-suelta={j.id} type="button" onClick={() => onTocar(j.id)} aria-pressed={j.id === elegido} aria-label={j.username} style={{ ...caja, cursor: 'pointer' }}>{ficha}</button>
            : <div key={j.id} data-ficha={j.id} style={caja}>{ficha}</div>
        }))
      })}
    </div>
  )
}
