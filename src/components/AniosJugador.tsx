'use client'

import { useState } from 'react'
import { Segmentado } from '@/components/Segmentado'
import { formatRating } from '@/lib/tier'
import type { TemporadasJugador, AnioJugador } from '@/lib/temporadas'

// Años pasados de un jugador y su histórico. El año en curso no va aquí: ese
// es el de la tarjeta de arriba, que arranca en ceros cada enero.
// Lo usan "Yo" y la ficha del panel, para que digan lo mismo.

type Fila = Omit<AnioJugador, 'anio' | 'puntaje_cierre'> & { puntaje_cierre?: number | null }

export function AniosJugador({ t, conGoles, conVotacion, conRating, titulo = 'Tus años' }: {
  t: TemporadasJugador
  conGoles: boolean
  conVotacion: boolean
  conRating: boolean
  titulo?: string
}) {
  const pasados = t.anios.filter(a => a.anio < t.actual && (a.jugados || a.premios || a.goles || a.asistencias))
  // Con muchos años, el selector no cabe en un teléfono: los 3 más recientes + histórico.
  const visibles = pasados.slice(0, 3)
  const [vista, setVista] = useState<string>(visibles[0] ? String(visibles[0].anio) : 'historico')
  if (!pasados.length) return null

  const fila: Fila = vista === 'historico' ? t.historico : (pasados.find(a => String(a.anio) === vista) ?? t.historico)
  const numeros: [number, string][] = [
    [fila.jugados, 'Partidos'],
    [fila.ganados, 'Ganados'],
    ...(conGoles ? [[fila.goles, 'Goles'], [fila.asistencias, 'Pases de gol']] as [number, string][] : []),
    ...(conVotacion ? [[fila.premios, 'Premios']] as [number, string][] : []),
  ]

  return (
    <div style={{ marginBottom: 28 }}>
      <h2 className="subtitulo" style={{ marginBottom: 12 }}>{titulo}</h2>
      <Segmentado
        label="Año"
        opciones={[...visibles.map(a => [String(a.anio), String(a.anio)] as const), ['historico', 'Histórico'] as const]}
        valor={vista}
        onChange={setVista}
      />
      <div style={{ background: 'var(--bg-card)', borderRadius: 16, padding: 16, marginTop: 12 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(64px, 1fr))', gap: 8 }}>
          {numeros.map(([n, texto]) => (
            <div key={texto}>
              <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.1 }}>{n}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 14 }}>{texto}</div>
            </div>
          ))}
        </div>
        <div style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 12, lineHeight: 1.5 }}>
          {vista === 'historico'
            ? `Desde que entró la app · ${t.historico.anios} ${t.historico.anios === 1 ? 'año' : 'años'}`
            : [
                fila.jugados ? `${fila.perdidos} perdidos · ${fila.empatados} empatados` : null,
                conRating && fila.puntaje_cierre != null ? `Cerró el año en ${formatRating(fila.puntaje_cierre)}` : null,
              ].filter(Boolean).join(' · ')}
        </div>
        {conVotacion && fila.premios_detalle.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
            {fila.premios_detalle.map(b => (
              <span key={b.badge_id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg-elevated)', borderRadius: 18, padding: '5px 11px', fontSize: 14 }}>
                <span aria-hidden>{b.emoji}</span>{b.nombre}
                {b.veces > 1 && <strong style={{ color: 'var(--amber)' }}>×{b.veces}</strong>}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
