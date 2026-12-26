// Funciones que cada club puede prender o apagar (app_settings). Puro: lo usan
// el servidor y la pantalla.
//
// Un ajuste que NO está guardado significa "prendido": así MBA, que no tiene
// estas claves, queda exactamente como antes. Los valores de un club nuevo se
// guardan explícitos al crearlo (AJUSTES_CLUB_NUEVO).

import { BADGES_SETTING_KEY, DEFAULT_BADGES, type Badge } from '@/lib/categorias'
import { CASTIGO_NO_VOTAR_KEY } from '@/lib/reconocimientos'

export const MODULOS = [
  { key: 'usar_invitados',        nombre: 'Invitados',          descripcion: 'Los jugadores pueden traer invitados',             defectoClubNuevo: true },
  { key: 'usar_uniforme',         nombre: 'Uniforme',           descripcion: 'Preguntar si tienen camiseta blanca y negra',      defectoClubNuevo: false },
  { key: 'usar_fondo',            nombre: 'Fondo',              descripcion: 'Caja del club: aportes, gastos y saldo',           defectoClubNuevo: false },
  { key: 'usar_votacion',         nombre: 'Votación',           descripcion: 'Evaluar y votar reconocimientos tras el partido',  defectoClubNuevo: true },
  { key: 'usar_pulgares',         nombre: 'Pulgares',           descripcion: 'Pulgar arriba o abajo dentro de la votación',      defectoClubNuevo: true },
  { key: 'usar_rating',           nombre: 'Puntaje',            descripcion: 'Calcular y mostrar el puntaje de cada jugador',    defectoClubNuevo: true },
  { key: 'usar_minitorneo',       nombre: 'Minitorneo',         descripcion: 'Partidos de tres equipos',                         defectoClubNuevo: false },
  { key: 'usar_votos_alineacion', nombre: 'Voto de alineación', descripcion: 'Votar si los equipos quedaron parejos',            defectoClubNuevo: false },
  { key: 'usar_balanceador_ia',   nombre: 'Balanceador IA',     descripcion: 'Armar equipos con IA (apagado: reparto simple)',   defectoClubNuevo: false },
  { key: 'usar_wrapped',          nombre: 'Wrapped',            descripcion: 'Resumen del año para compartir',                   defectoClubNuevo: false },
] as const

export type ModuloKey = (typeof MODULOS)[number]['key']
export const MODULO_KEYS: readonly ModuloKey[] = MODULOS.map(m => m.key)

export function moduloActivo(settings: object | null | undefined, key: ModuloKey): boolean {
  const v = (settings as Record<string, unknown> | null | undefined)?.[key]
  return v !== false && v !== 'false'
}

const RECONOCIMIENTOS_NEUTROS: Badge[] = DEFAULT_BADGES.filter(b => b.signo === 'positivo')

export const AJUSTES_CLUB_NUEVO: Record<string, unknown> = {
  ...Object.fromEntries(MODULOS.map(m => [m.key, m.defectoClubNuevo])),
  [CASTIGO_NO_VOTAR_KEY]: false,
  [BADGES_SETTING_KEY]: RECONOCIMIENTOS_NEUTROS,
}
