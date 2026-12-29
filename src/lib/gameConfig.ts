// Per-club game configuration — how the club's teams are set up and play.
// Stored in app_settings (one row per key per club). Superadmin-only writes.
// Single source of truth for keys, defaults and labels (server + admin UI).

import { MAX_EQUIPOS, MIN_EQUIPOS_MINI } from '@/lib/camiseta'
import { MAX_TITULARES } from '@/lib/formacion'
import type { ModuloKey } from '@/lib/modulos'

// `modulo`: el ajuste solo se muestra si esa función está prendida.
export const GAME_CONFIG = [
  { key: 'cupos_default',        label: 'Cupos partido normal',     desc: 'Jugadores por partido normal',           def: '14', min: 2,  max: 40 },
  { key: 'equipos_minitorneo',   label: 'Equipos por minitorneo',   desc: `De ${MIN_EQUIPOS_MINI} a ${MAX_EQUIPOS}`, def: '3',  min: MIN_EQUIPOS_MINI, max: MAX_EQUIPOS, modulo: 'usar_minitorneo' },
  { key: 'jugadores_minitorneo', label: 'Jugadores por equipo',     desc: 'En los minitorneos, con suplentes',      def: '7',  min: 3,  max: MAX_TITULARES, modulo: 'usar_minitorneo' },
  { key: 'max_invitados',        label: 'Invitados por jugador',    desc: 'Máximo de invitados por jugador/partido', def: '3',  min: 0,  max: 10, modulo: 'usar_invitados' },
  { key: 'hora_partido_default', label: 'Hora de partido',          desc: 'Hora por defecto al crear partidos (HH:MM)',    def: '19:00' },
  { key: 'hora_apertura_default', label: 'Hora de apertura',        desc: 'Hora por defecto de apertura de inscripciones (HH:MM)', def: '10:00' },
  { key: 'dias_antes_default',   label: 'Días antes (apertura)',    desc: 'Días antes del partido en que abren inscripciones', def: '2', min: 0, max: 14 },
] as const satisfies readonly { modulo?: ModuloKey; [k: string]: unknown }[]

export const GAME_CONFIG_KEYS = GAME_CONFIG.map(c => c.key) as readonly string[]

export type GameConfigKey = typeof GAME_CONFIG[number]['key']

/** Read a numeric game setting with its default. */
export function gameNumber(settings: Record<string, unknown>, key: GameConfigKey): number {
  const def = GAME_CONFIG.find(c => c.key === key)!.def
  const raw = settings[key]
  const n = parseInt(String(raw ?? def), 10)
  return isNaN(n) ? parseInt(def, 10) : n
}

/** Read a string game setting with its default. */
export function gameString(settings: Record<string, unknown>, key: GameConfigKey): string {
  const def = GAME_CONFIG.find(c => c.key === key)!.def
  const raw = settings[key]
  return typeof raw === 'string' && raw.length > 0 ? raw : def
}
