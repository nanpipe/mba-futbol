// La parte de `alineacion.ts` que no toca la base, para poder probarla sola.

export interface EquipoAlineacion {
  id: string
  color: string | null
  portero_fijo: boolean | null
  /** Ids en orden: arquero, líneas y banca. Null en equipos de antes de 2027. */
  alineacion: string[] | null
}

export interface Miembro { player_id: string; equipo_id: string; username: string }
export interface Confirmado { player_id: string; username: string }

export interface Cambio {
  equipo_id: string
  color: string
  sale: string            // username
  entra: string | null    // username, o null si no hubo reemplazo
  eraPorteroFijo: boolean
}

export interface PlanAlineacion {
  /** Filas de equipo_jugadores a borrar. */
  borrar: { player_id: string; equipo_id: string }[]
  /** Filas de equipo_jugadores a crear. */
  agregar: { player_id: string; equipo_id: string; username: string }[]
  /** Cómo queda cada equipo que cambió. */
  equipos: Map<string, Pick<EquipoAlineacion, 'portero_fijo' | 'alineacion'>>
  cambios: Cambio[]
  /** Confirmados que no reemplazan a nadie (entraron con cupo libre). */
  sueltos: { username: string; equipo_id: string; color: string }[]
}

const COLOR_LABEL: Record<string, string> = { blanco: 'Blanco', negro: 'Negro', morado: 'Morado' }
export const nombreColor = (c: string | null) => (c && COLOR_LABEL[c]) || 'su equipo'

/**
 * Calcula qué cambiar. Pura: no toca la base, así se puede probar sola.
 *
 * `confirmados` va en el orden en que se inscribieron: si salen dos y entran
 * dos a la vez, el primero de la lista de espera toma el primer lugar libre.
 */
export function planearAlineacion(
  equipos: EquipoAlineacion[],
  miembros: Miembro[],
  confirmados: Confirmado[]
): PlanAlineacion {
  const confirmadoId = new Set(confirmados.map(c => c.player_id))
  const enEquipo = new Set(miembros.map(m => m.player_id))
  const porId = new Map(equipos.map(e => [e.id, e]))

  // Los que siguen en un equipo pero ya no están confirmados.
  const salen = miembros.filter(m => !confirmadoId.has(m.player_id) && porId.has(m.equipo_id))
  // Los confirmados que no están en ningún equipo.
  const entran = confirmados.filter(c => !enEquipo.has(c.player_id))

  const plan: PlanAlineacion = { borrar: [], agregar: [], equipos: new Map(), cambios: [], sueltos: [] }
  if (salen.length === 0 && entran.length === 0) return plan

  // Copias de trabajo, solo de los equipos que se tocan.
  const trabajo = (equipoId: string) => {
    let t = plan.equipos.get(equipoId)
    if (!t) {
      const e = porId.get(equipoId)!
      t = { portero_fijo: e.portero_fijo, alineacion: e.alineacion && [...e.alineacion] }
      plan.equipos.set(equipoId, t)
    }
    return t
  }

  // Tamaño de cada equipo, para mandar a los que entran sin reemplazar a nadie
  // al equipo que quedó con menos gente.
  const tam = new Map<string, number>()
  for (const e of equipos) tam.set(e.id, 0)
  for (const m of miembros) if (porId.has(m.equipo_id)) tam.set(m.equipo_id, (tam.get(m.equipo_id) ?? 0) + 1)

  const cola = [...entran]

  for (const s of salen) {
    const e = porId.get(s.equipo_id)!
    const t = trabajo(s.equipo_id)
    const r = cola.shift() ?? null
    plan.borrar.push({ player_id: s.player_id, equipo_id: s.equipo_id })
    tam.set(s.equipo_id, (tam.get(s.equipo_id) ?? 1) - 1)

    const eraPorteroFijo = !!t.portero_fijo && t.alineacion?.[0] === s.player_id

    if (r) {
      plan.agregar.push({ player_id: r.player_id, equipo_id: s.equipo_id, username: r.username })
      tam.set(s.equipo_id, (tam.get(s.equipo_id) ?? 0) + 1)
      t.alineacion = t.alineacion && t.alineacion.map(id => (id === s.player_id ? r.player_id : id))
    } else {
      t.alineacion = t.alineacion && t.alineacion.filter(id => id !== s.player_id)
    }

    // El que entra no tiene por qué ser portero: el equipo pasa a rotar el arco.
    if (eraPorteroFijo) t.portero_fijo = false

    plan.cambios.push({
      equipo_id: s.equipo_id,
      color: nombreColor(e.color),
      sale: s.username,
      entra: r?.username ?? null,
      eraPorteroFijo,
    })
  }

  // Confirmados de sobra: entraron con un cupo que estaba libre, no en lugar
  // de alguien. Van al equipo más corto, al final de la banca.
  for (const r of cola) {
    const destino = [...equipos].sort((a, b) => (tam.get(a.id) ?? 0) - (tam.get(b.id) ?? 0))[0]
    if (!destino) break
    plan.agregar.push({ player_id: r.player_id, equipo_id: destino.id, username: r.username })
    tam.set(destino.id, (tam.get(destino.id) ?? 0) + 1)
    const t = trabajo(destino.id)
    t.alineacion = t.alineacion && [...t.alineacion, r.player_id]
    plan.sueltos.push({ username: r.username, equipo_id: destino.id, color: nombreColor(destino.color) })
  }

  return plan
}

/** El texto del aviso a los jugadores. */
export function textoCambios(plan: PlanAlineacion, tamFinal: Map<string, number>): string[] {
  const lineas: string[] = []
  for (const c of plan.cambios) {
    lineas.push(c.entra
      ? `${c.color}: sale ${c.sale}, entra ${c.entra}.`
      : `${c.color}: sale ${c.sale}, no hay reemplazo — juegan con ${tamFinal.get(c.equipo_id) ?? '?'}.`)
  }
  for (const s of plan.sueltos) lineas.push(`${s.color}: entra ${s.username}.`)
  return lineas
}
