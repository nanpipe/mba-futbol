'use client'

import { moduloActivo } from '@/lib/modulos'
import { useClub } from '@/hooks/useClub'
import { useState } from 'react'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { SectionHeader } from '@/components/SectionHeader'
import { FormLabel } from '@/components/FormLabel'
import { ButtonGroup } from '@/components/ButtonGroup'
import { Card } from '@/components/Card'
import { ModalOverlay } from '@/components/ModalOverlay'
import { PerfilJugadorModal } from '@/components/admin/PerfilJugadorModal'
import type { Player, AdminAction } from '@/types/admin'
import { ratingTierStyle, formatRating } from '@/lib/tier'
import { BASE_RATING } from '@/lib/puntaje'
import { fechaColombia } from '@/lib/promoHora'
import { AUSENCIA_MAX_DIAS } from '@/lib/ausencia'
import { colorDeRol } from '@/lib/roles'
import { Icono } from '@/components/Icono'
import { Chip } from '@/components/Chip'

const fechaCorta = (f: string) => new Date(f + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })

type Filtro = 'uniforme' | 'push'

interface Props {
  players: Player[]
  playerIdsWithPush: Set<string>
  accionAdmin: AdminAction
  isSuperAdmin: boolean
  usarUniforme?: boolean
}

export function TabJugadores({ players, playerIdsWithPush, accionAdmin, isSuperAdmin, usarUniforme = true }: Props) {
  const [editModal, setEditModal] = useState<Player | null>(null)
  const conRating = moduloActivo(useClub().settings, 'usar_rating')
  const [editSuspenderOpen, setEditSuspenderOpen] = useState(false)
  const [editBanRazon, setEditBanRazon] = useState('')
  const [editBanFecha, setEditBanFecha] = useState('')
  const [editDeleteOpen, setEditDeleteOpen] = useState(false)
  const [editDeleteConfirm, setEditDeleteConfirm] = useState('')

  const isPrivileged = (role: string) => role === 'admin' || role === 'superadmin'
  const roleOrder = (role: string) => role === 'superadmin' ? 0 : role === 'admin' ? 1 : 2

  const baneados = players.filter(p => p.baneado && !isPrivileged(p.role))

  // ── Filtros y orden de la lista de activos ────────────────────────────────
  // Con 37 miembros la lista no se recorre, se busca. Los filtros son los tres
  // datos por los que un admin abre esta pantalla: quién tiene uniforme, a
  // quién le llegan las notificaciones, y quién está arriba en puntaje.
  const [filtros, setFiltros] = useState<Set<Filtro>>(new Set())
  const [porPuntaje, setPorPuntaje] = useState(false)
  const [busca, setBusca] = useState('')
  const alternarFiltro = (f: Filtro) => setFiltros(prev => {
    const s = new Set(prev)
    if (s.has(f)) s.delete(f); else s.add(f)
    return s
  })

  const todosActivos = players.filter(p => p.aprobado && !p.baneado)
  const conUniforme = todosActivos.filter(p => p.uniform).length
  const conPush = todosActivos.filter(p => playerIdsWithPush.has(p.id)).length

  const activos = todosActivos
    .filter(p => p.username.toLowerCase().includes(busca.trim().toLowerCase()))
    .filter(p => !filtros.has('uniforme') || p.uniform)
    .filter(p => !filtros.has('push') || playerIdsWithPush.has(p.id))
    .sort((a, b) => {
      // Por puntaje el rol no manda: la pregunta es quién juega mejor, y un
      // admin en la mitad de la tabla debe salir en la mitad de la tabla.
      if (porPuntaje && conRating) {
        const d = (b.habilidad ?? BASE_RATING) - (a.habilidad ?? BASE_RATING)
        if (d !== 0) return d
        return a.username.localeCompare(b.username)
      }
      const ro = roleOrder(a.role) - roleOrder(b.role)
      if (ro !== 0) return ro
      return a.username.localeCompare(b.username)
    })

  const [numero, setNumero] = useState('')
  const guardarNumero = async () => {
    if (!editModal) return
    const ok = await accionAdmin('guardar_numero', { player_id: editModal.id, numero })
    if (ok) setEditModal(prev => prev ? { ...prev, numero: numero === '' ? null : Number(numero) } : prev)
  }

  const toggleUniforme = async () => {
    if (!editModal) return
    const ok = await accionAdmin('toggle_uniform', { player_id: editModal.id })
    if (ok) setEditModal(prev => prev ? { ...prev, uniform: !prev.uniform } : prev)
  }

  // ── Ausencia ────────────────────────────────────────────────────────────
  // Vive dentro del modal de editar. Por eso "Editar" se muestra también para
  // admins y superadmins: marcar ausencia es lo único que se les puede hacer,
  // y antes tenían su propio botón ✈️ en la fila.
  const [ausenciaHasta, setAusenciaHasta] = useState('')
  const hoy = fechaColombia()
  const maxAusencia = fechaColombia(new Date(Date.now() + AUSENCIA_MAX_DIAS * 86400000))
  const ausenteActiva = (p: Player) => !!p.ausente_hasta && p.ausente_hasta >= hoy

  const guardarAusencia = async (hasta: string) => {
    if (!editModal) return
    const ok = await accionAdmin('marcar_ausencia', { player_id: editModal.id, hasta })
    if (ok) cerrarEdit()
  }

  // ── Ver perfil ──────────────────────────────────────────────────────────
  const [perfilId, setPerfilId] = useState<string | null>(null)

  const abrirEdit = (p: Player) => {
    setEditModal(p)
    setNumero(p.numero == null ? '' : String(p.numero))
    setEditSuspenderOpen(false)
    setEditBanRazon('')
    setEditBanFecha('')
    setEditDeleteOpen(false)
    setEditDeleteConfirm('')
    setAusenciaHasta(ausenteActiva(p) ? p.ausente_hasta! : '')
  }

  const cerrarEdit = () => {
    setEditModal(null)
    setEditSuspenderOpen(false)
    setEditBanRazon('')
    setEditBanFecha('')
    setEditDeleteOpen(false)
    setEditDeleteConfirm('')
  }

  const enviarRecuperacion = async () => {
    if (!editModal) return
    if (!window.confirm(`¿Enviar a ${editModal.username} un correo para cambiar su contraseña?`)) return
    await accionAdmin('enviar_recuperacion', { player_id: editModal.id })
  }

  const confirmarSuspender = async () => {
    if (!editModal) return
    const ok = await accionAdmin('banear', {
      player_id: editModal.id,
      razon: editBanRazon || 'Multa pendiente',
      fecha_liberacion: editBanFecha || '',
    })
    if (ok) cerrarEdit()
  }

  const confirmarEliminar = async () => {
    if (!editModal || editDeleteConfirm !== editModal.username) return
    const ok = await accionAdmin('eliminar_jugador', { player_id: editModal.id })
    if (ok) cerrarEdit()
  }

  return (
    <>
      <div id="tab-jugadores" className="fade-in">
        {/* SUSPENDIDOS */}
        {baneados.length > 0 && (
          <div style={{ marginBottom: 40 }}>
            <SectionHeader title="Suspendidos" count={baneados.length} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {baneados.map(p => (
                <div key={p.id} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '14px 16px', background: 'var(--neg-bg)',
                  border: '1px solid var(--neg-deep)', borderRadius: 10,
                  flexWrap: 'wrap', gap: 12,
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                      <span style={{ fontSize: 15 }}>{p.username}</span>
                      <span className="badge badge-red">Suspendido</span>
                    </div>
                    <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                      {p.razon_ban}
                      {p.fecha_liberacion && ` · hasta ${new Date(p.fecha_liberacion).toLocaleDateString('es-CO')}`}
                    </div>
                  </div>
                  <ButtonGroup gap={8}>
                    <button onClick={() => abrirEdit(p)} className="btn btn-ghost" style={{ padding: '8px 14px' }}>
                      Editar
                    </button>
                    <button
                      onClick={() => accionAdmin('liberar', { player_id: p.id })}
                      className="btn btn-ghost"
                      style={{ padding: '8px 16px' }}
                    >
                      Liberar
                    </button>
                  </ButtonGroup>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ACTIVOS */}
        <div>
          <SectionHeader title="Miembros activos" count={activos.length} />

          <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nombre" aria-label="Buscar jugador" style={{ marginBottom: 12 }} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            {usarUniforme && (
              <Chip activo={filtros.has('uniforme')} onClick={() => alternarFiltro('uniforme')}>
                <Icono n="camiseta" /> Uniforme {conUniforme}
              </Chip>
            )}
            <Chip activo={filtros.has('push')} onClick={() => alternarFiltro('push')}>
              <Icono n="campana" /> Avisos {conPush}
            </Chip>
            {conRating && (
              <Chip activo={porPuntaje} onClick={() => setPorPuntaje(v => !v)}>
                <Icono n="estrella" /> Mayor puntaje
              </Chip>
            )}
            {(filtros.size > 0 || porPuntaje || busca) && (
              <button
                onClick={() => { setFiltros(new Set()); setPorPuntaje(false); setBusca('') }}
                style={{ minHeight: 44, padding: '0 10px', fontSize: 15, cursor: 'pointer', border: 'none', background: 'none', color: 'var(--text-muted)' }}
              >
                Limpiar
              </button>
            )}
          </div>

          {activos.length === 0 && (
            <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', padding: '16px 0' }}>
              {todosActivos.length === 0 ? 'Todavía no hay jugadores.' : 'Nadie cumple con eso.'}
            </div>
          )}

          <div>
            {activos.map(p => (
              <button key={p.id} className="fila" onClick={() => setPerfilId(p.id)} aria-label={`Ver la ficha de ${p.username}`}>
                <PlayerAvatar url={p.avatar_url} username={p.username} numero={p.numero} size={48} />
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{p.username}</span>
                    {p.role !== 'player' && <span style={{ fontSize: 13, fontWeight: 600, color: colorDeRol(p.role).acento }}>{p.role === 'superadmin' ? 'Superadmin' : 'Admin'}</span>}
                  </span>
                  {conRating && <span style={{ display: 'block', fontSize: 14, color: 'var(--text-muted)' }}>{formatRating(p.habilidad)} · {ratingTierStyle(p.habilidad ?? BASE_RATING).label}</span>}
                  {ausenteActiva(p) && <span style={{ display: 'block', fontSize: 14, color: 'var(--info)' }}><Icono n="avion" size={14} /> Ausente hasta el {fechaCorta(p.ausente_hasta!)}</span>}
                </span>
                {/* Solo cuando sí tiene: lo normal no necesita icono. */}
                {usarUniforme && p.uniform && <span role="img" aria-label="Con uniforme" style={{ color: 'var(--text-muted)' }}><Icono n="camiseta" size={20} /></span>}
                {playerIdsWithPush.has(p.id) && <span role="img" aria-label="Recibe avisos" style={{ color: 'var(--text-muted)' }}><Icono n="campana" size={20} /></span>}
                <span aria-hidden style={{ color: 'var(--primary)' }}>→</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Modal Editar Jugador */}
      {editModal && (
        <ModalOverlay onCerrar={cerrarEdit}>
          <Card style={{ width: '100%', maxWidth: 420, margin: 'auto', overflowY: 'auto', maxHeight: '80vh' }} padding={24}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
              <PlayerAvatar url={editModal.avatar_url} username={editModal.username} numero={editModal.numero} size={48} />
              <div>
                <div className="display" style={{ fontSize: 20 }}>{editModal.username}</div>
                <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 2 }}>{editModal.email}</div>
              </div>
            </div>

            {/* ── Ausencia ── */}
            <div style={{
              marginBottom: 20, padding: '14px 16px',
              background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 10,
            }}>
              <div className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 8 }}>
                <Icono n="avion" /> Ausencia
              </div>
              <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.7, marginBottom: 14 }}>
                Para viajes o lesiones. Mientras esté ausente:<br />
                {conRating && <>· no pierde puntaje por no inscribirse<br /></>}
                · no recibe avisos de inscripción ni de cupos<br />
                · no puede inscribirse solo — si vuelve antes, quítasela<br />
                · si juega igual, el partido cuenta normal
              </div>

              {ausenteActiva(editModal) && (
                <div className="mono" style={{ fontSize: 13, color: 'var(--info)', marginBottom: 12 }}>
                  Ausente desde el {fechaCorta(editModal.ausente_desde!)} hasta el {fechaCorta(editModal.ausente_hasta!)}.
                </div>
              )}

              <FormLabel label="Ausente hasta" />
              <input type="date" value={ausenciaHasta} min={hoy} max={maxAusencia} onChange={e => setAusenciaHasta(e.target.value)} />
              <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 4 }}>
                Empieza hoy. Máximo {AUSENCIA_MAX_DIAS} días.
              </div>

              <ButtonGroup gap={10} marginTop={14}>
                <button
                  onClick={() => guardarAusencia(ausenciaHasta)}
                  disabled={!ausenciaHasta}
                  className="btn btn-ghost"
                  style={{ flex: 1, justifyContent: 'center', opacity: ausenciaHasta ? 1 : 0.4 }}
                >
                  {ausenteActiva(editModal) ? 'Actualizar ausencia' : 'Marcar ausente'}
                </button>
                {ausenteActiva(editModal) && (
                  <button
                    onClick={() => guardarAusencia('')}
                    className="btn btn-ghost"
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    Volvió
                  </button>
                )}
              </ButtonGroup>
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, marginBottom: 20 }}>
              <div style={{ flex: 1 }}>
                <label htmlFor="numero-camiseta" className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', display: 'block', marginBottom: 8 }}>Número de camiseta</label>
                <input id="numero-camiseta" inputMode="numeric" maxLength={2} placeholder="Sin número" value={numero} onChange={e => setNumero(e.target.value.replace(/\D/g, ''))} />
              </div>
              <button onClick={guardarNumero} disabled={numero === String(editModal.numero ?? '')} className="btn btn-ghost">Guardar</button>
            </div>

            {usarUniforme && (
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                padding: '12px 14px', marginBottom: 20,
                background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 10,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span style={{ color: 'var(--primary)', lineHeight: 1 }}><Icono n="camiseta" size={24} /></span>
                  {editModal.uniform ? (
                    <span className="mono" style={{ fontSize: 13, color: 'var(--pos)', background: 'var(--pos-soft)', padding: '2px 5px', borderRadius: 14 }}>Uniforme</span>
                  ) : (
                    <span className="mono" style={{ fontSize: 13, color: 'var(--text-dim)' }}>Sin uniforme</span>
                  )}
                </div>
                <button
                  onClick={toggleUniforme}
                  className="btn btn-ghost"
                  style={{ padding: '6px 12px', whiteSpace: 'nowrap' }}
                >
                  {editModal.uniform ? 'Quitar' : 'Asignar'}
                </button>
              </div>
            )}

            {isSuperAdmin && !isPrivileged(editModal.role) && (
              <button onClick={enviarRecuperacion} className="btn btn-ghost" style={{ width: '100%', marginBottom: 12 }}>
                Enviar enlace para cambiar contraseña
              </button>
            )}
            {/* Danger zone — no aplica a admins: el API rechaza suspenderlos y
                eliminarlos, así que mostrar los botones sería mentir. */}
            {!isPrivileged(editModal.role) && (
            <div style={{ marginTop: 28, borderTop: '1px solid var(--neg-deep)', paddingTop: 20 }}>
              <SectionHeader title="Zona de riesgo" />

              {!editModal.baneado && (
                <div style={{ marginBottom: 14 }}>
                  <button
                    onClick={() => { setEditSuspenderOpen(o => !o); setEditDeleteOpen(false) }}
                    className="btn btn-danger"
                    style={{ padding: '8px 16px', width: '100%', justifyContent: 'center' }}
                  >
                    {editSuspenderOpen ? 'Cancelar suspensión' : 'Suspender jugador'}
                  </button>
                  {editSuspenderOpen && (
                    <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 12, background: 'var(--neg-bg)', border: '1px solid var(--neg-deep)', borderRadius: 10, padding: 14 }}>
                      <div>
                        <FormLabel label="Razón" />
                        <input type="text" value={editBanRazon} onChange={e => setEditBanRazon(e.target.value)} placeholder="Multa pendiente, no asistió..." />
                      </div>
                      <div>
                        <FormLabel label="Suspendido hasta (opcional)" />
                        <input type="date" value={editBanFecha} onChange={e => setEditBanFecha(e.target.value)} />
                        <div className="mono" style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 4 }}>Vacío: hasta que un admin lo libere.</div>
                      </div>
                      <button onClick={confirmarSuspender} className="btn btn-danger" style={{ justifyContent: 'center', padding: '10px' }}>
                        Confirmar suspensión
                      </button>
                    </div>
                  )}
                </div>
              )}

              {isSuperAdmin && <div>
                <button
                  onClick={() => { setEditDeleteOpen(o => !o); setEditSuspenderOpen(false); setEditDeleteConfirm('') }}
                  className="btn btn-danger"
                  style={{ width: '100%' }}
                >
                  {editDeleteOpen ? 'Cancelar' : 'Eliminar jugador permanentemente'}
                </button>
                {editDeleteOpen && (
                  <div style={{ marginTop: 12, background: 'var(--neg-bg)', border: '1px solid var(--neg-line)', borderRadius: 10, padding: 14 }}>
                    <p className="mono" style={{ fontSize: 13, color: 'var(--red)', marginBottom: 12, lineHeight: 1.5 }}>
                      Esta acción es <strong>irreversible</strong>. Se eliminará la cuenta y todas sus inscripciones históricas.
                    </p>
                    <label className="mono" style={{ fontSize: 13, color: 'var(--text-muted)', display: 'block', marginBottom: 8 }}>
                      Escribe <strong style={{ color: 'var(--red)' }}>{editModal.username}</strong> para confirmar
                    </label>
                    <input
                      type="text"
                      value={editDeleteConfirm}
                      onChange={e => setEditDeleteConfirm(e.target.value)}
                      placeholder={editModal.username}
                      style={{ marginBottom: 12 }}
                    />
                    <button
                      onClick={confirmarEliminar}
                      disabled={editDeleteConfirm !== editModal.username}
                      className="btn btn-danger"
                      style={{ width: '100%', justifyContent: 'center', padding: '10px', opacity: editDeleteConfirm !== editModal.username ? 0.4 : 1 }}
                    >
                      Eliminar permanentemente
                    </button>
                  </div>
                )}
              </div>}
            </div>
            )}
          </Card>
        </ModalOverlay>
      )}

      {/* Ficha del jugador — solo lectura, con la puerta a editar */}
      {perfilId && (
        <PerfilJugadorModal
          playerId={perfilId}
          onClose={() => setPerfilId(null)}
          onEditar={() => {
            const p = players.find(j => j.id === perfilId)
            if (!p) return
            setPerfilId(null)
            abrirEdit(p)
          }}
        />
      )}
    </>
  )
}
