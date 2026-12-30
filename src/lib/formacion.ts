/**
 * Formaciones: '2-3-1' son las líneas de atrás hacia adelante, sin contar al
 * arquero. Los titulares salen de ahí (la suma más uno); el resto es banca.
 */
export const MIN_TITULARES = 5
export const MAX_TITULARES = 11

// Las que se usan de verdad en cada formato; la primera es con la que se empieza.
// El 10 contra 10 no tiene formaciones propias: son las de 11 con uno menos.
export const FORMACIONES: Record<number, readonly string[]> = {
  5: ['1-2-1', '2-2', '3-1', '2-1-1', '1-1-2'],
  6: ['2-2-1', '1-3-1', '2-1-2', '3-1-1', '3-2'],
  7: ['2-3-1', '3-2-1', '2-2-2', '3-1-2'],
  8: ['3-3-1', '2-3-2', '3-2-2', '2-4-1'],
  9: ['3-3-2', '3-2-3', '4-3-1', '2-4-2', '3-4-1'],
  10: ['4-4-1', '4-3-2', '3-4-2'],
  11: ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '4-1-4-1', '3-4-3', '5-3-2'],
}

/** Las líneas, o null si el texto no es una formación jugable. */
export function lineasDe(formacion: unknown): number[] | null {
  if (typeof formacion !== 'string' || !/^[1-6](-[1-6]){1,3}$/.test(formacion)) return null
  const lineas = formacion.split('-').map(Number)
  const titulares = lineas.reduce((a, b) => a + b, 1)
  return titulares >= MIN_TITULARES && titulares <= MAX_TITULARES ? lineas : null
}

/** Cuántos arrancan. 0 si no hay formación. */
export const titularesDe = (formacion: unknown): number =>
  lineasDe(formacion)?.reduce((a, b) => a + b, 1) ?? 0

/** La formación con la que se empieza, según cuántos hay por equipo. */
export function formacionPara(porEquipo: number): string {
  return FORMACIONES[Math.min(MAX_TITULARES, Math.max(MIN_TITULARES, Math.floor(porEquipo)))][0]
}

/** Primero los de `orden`, en ese orden; después los que no estén ahí. */
export function ordenar<T extends { id: string }>(gente: T[], orden: string[] | null): T[] {
  const puesto = new Map((orden ?? []).map((id, i) => [id, i]))
  return [...gente].sort((a, b) => (puesto.get(a.id) ?? Infinity) - (puesto.get(b.id) ?? Infinity) || 0)
}

function mezclar<T>(gente: T[], azar: () => number): T[] {
  const bolsa = [...gente]
  for (let i = bolsa.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [bolsa[i], bolsa[j]] = [bolsa[j], bolsa[i]]
  }
  return bolsa
}

interface ConPosicion { posicion: string; posiciones?: string[] | null }

const PUESTO: Record<string, number> = { portero: 0, defensa: 1, medio: 2, delantero: 3 }
/** Las que marcó en su perfil; la primera es la principal. */
const posicionesDe = (p: ConPosicion) => (p.posiciones?.length ? p.posiciones : [p.posicion])
const principal = (p: ConPosicion) => PUESTO[posicionesDe(p)[0]] ?? 2

/** Qué es cada puesto de la cancha, en el orden de la lista. */
const puestosDe = (formacion: unknown): number[] =>
  [0, ...(lineasDe(formacion) ?? []).flatMap((n, i, l) => Array<number>(n).fill(i === 0 ? 1 : i === l.length - 1 ? 3 : 2))]

/** Qué tan mal le queda un puesto a alguien: 0 es el suyo. El arco, solo para porteros si se puede. */
function costo(p: ConPosicion, puesto: number): number {
  return Math.min(...posicionesDe(p).map((x, i) => {
    const suyo = PUESTO[x]
    const c = suyo === undefined ? (puesto === 0 ? 1.5 : 0.5) : suyo === puesto ? 0 : suyo === 0 || puesto === 0 ? 5 : Math.abs(suyo - puesto)
    return c + i * 0.1
  }))
}

/**
 * Ordena a un equipo para que cada quien quede en la posición que marcó: los
 * que calzan van de titulares y el resto, a la banca. En igualdad manda el
 * orden en que venían; con portero fijo, el primero no se mueve.
 */
export function acomodar<T extends ConPosicion>(gente: T[], formacion: unknown, porteroFijo: boolean): T[] {
  const puestos = puestosDe(formacion)
  const lugar: (T | undefined)[] = porteroFijo ? [gente[0]] : []
  const parejas = gente.flatMap((p, i) => puestos.map((x, k) => ({ p, i, k, c: costo(p, x) })))
    .sort((a, b) => a.c - b.c || a.i - b.i || a.k - b.k)
  const puestosYa = new Set(porteroFijo ? gente.slice(0, 1) : [])
  for (const { p, k } of parejas) if (!lugar[k] && !puestosYa.has(p)) { lugar[k] = p; puestosYa.add(p) }
  // Si dos quedan mejor cambiados (un medio que también es delantero), se cambian.
  for (let cambio = true; cambio;) {
    cambio = false
    for (let a = porteroFijo ? 1 : 0; a < puestos.length; a++) for (let b = a + 1; b < puestos.length; b++) {
      const x = lugar[a], y = lugar[b]
      if (x && y && costo(y, puestos[a]) + costo(x, puestos[b]) < costo(x, puestos[a]) + costo(y, puestos[b]) - 0.01) { lugar[a] = y; lugar[b] = x; cambio = true }
    }
  }
  return [...lugar.filter((p): p is T => !!p), ...gente.filter(p => !puestosYa.has(p))]
}

/**
 * Los titulares en su puesto, con `null` donde falta alguien. Completo es la
 * lista tal cual; incompleto, los huecos quedan donde menos estorban, sin
 * cambiar el orden: un delantero solo no aparece de arquero.
 */
export function ubicar<T extends ConPosicion>(gente: T[], formacion: unknown, porteroFijo: boolean): (T | null)[] {
  const puestos = puestosDe(formacion)
  if (gente.length >= puestos.length) return gente.slice(0, puestos.length)
  const mejor = (i: number, k: number): { c: number; l: (T | null)[] } => {
    if (i === gente.length) return { c: 0, l: puestos.slice(k).map(() => null) }
    const resto = mejor(i + 1, k + 1)
    const aca = { c: costo(gente[i], puestos[k]) + resto.c, l: [gente[i], ...resto.l] }
    if (puestos.length - k === gente.length - i || (porteroFijo && k === 0)) return aca
    const salta = mejor(i, k + 1)
    return salta.c < aca.c ? { c: salta.c, l: [null, ...salta.l] } : aca
  }
  return mejor(0, 0).l
}

/** Mete a alguien junto a los de su posición, sin cambiar el orden de los demás. */
export function insertar<T extends ConPosicion>(gente: T[], nuevo: T, porteroFijo: boolean): T[] {
  const i = gente.findIndex((p, k) => !(porteroFijo && k === 0) && principal(p) > principal(nuevo))
  return i < 0 ? [...gente, nuevo] : [...gente.slice(0, i), nuevo, ...gente.slice(i)]
}

/**
 * Suma a `gente` al azar a los equipos: quedan del mismo tamaño (o con uno de
 * diferencia) y con las posiciones repartidas. A quien ya está en un equipo no
 * lo mueve.
 */
export function repartir<T extends ConPosicion>(gente: T[], equipos: T[][], azar = Math.random): T[][] {
  const listas = equipos.map(e => [...e])
  // En orden al azar: el que sobra no cae siempre en el primer equipo.
  const turnos = mezclar(listas, azar)
  for (const p of mezclar(gente, azar).sort((a, b) => principal(a) - principal(b))) {
    const iguales = (l: T[]) => l.filter(x => principal(x) === principal(p)).length
    turnos.sort((a, b) => (principal(p) === 0 ? iguales(a) - iguales(b) : 0) || a.length - b.length || iguales(a) - iguales(b))[0].push(p)
  }
  return listas
}

/**
 * Sortea quién arranca y el orden de la banca, cada quien en su posición. Con
 * portero fijo, el primero de la lista no entra al sorteo.
 */
export function sortear<T extends ConPosicion>(gente: T[], formacion: unknown, porteroFijo: boolean, azar = Math.random): T[] {
  const fijo = porteroFijo ? 1 : 0
  return acomodar([...gente.slice(0, fijo), ...mezclar(gente.slice(fijo), azar)], formacion, porteroFijo)
}
