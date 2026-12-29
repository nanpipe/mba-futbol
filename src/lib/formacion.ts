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

/**
 * Suma a `gente` al azar a los equipos: quedan del mismo tamaño (o con uno de
 * diferencia) y los porteros separados. A quien ya está en un equipo no lo mueve.
 */
export function repartir<T extends { posicion: string }>(gente: T[], equipos: T[][], azar = Math.random): T[][] {
  const listas = equipos.map(e => [...e])
  const porteros = (l: T[]) => l.filter(p => p.posicion === 'portero').length
  // En orden al azar: el que sobra no cae siempre en el primer equipo.
  const turnos = mezclar(listas, azar)
  const mezclados = mezclar(gente, azar)
  for (const p of [...mezclados.filter(x => x.posicion === 'portero'), ...mezclados.filter(x => x.posicion !== 'portero')]) {
    turnos.sort((a, b) => (p.posicion === 'portero' ? porteros(a) - porteros(b) : 0) || a.length - b.length)[0].push(p)
  }
  return listas
}

const ATRAS_ADELANTE: Record<string, number> = { portero: 0, defensa: 1, medio: 2, cualquiera: 2, delantero: 3 }

/**
 * Sortea quién arranca y el orden de la banca. Los titulares se acomodan por su
 * posición; con portero fijo, el primero de la lista no entra al sorteo.
 */
export function sortear<T extends { posicion: string }>(gente: T[], titulares: number, porteroFijo: boolean, azar = Math.random): T[] {
  const fijo = porteroFijo ? gente.slice(0, 1) : []
  const bolsa = mezclar(gente.slice(fijo.length), azar)
  // Si hay portero, arranca uno: no se queda en la banca con un defensa en el arco.
  const arquero = porteroFijo ? -1 : bolsa.findIndex(p => p.posicion === 'portero')
  if (arquero > 0) bolsa.unshift(...bolsa.splice(arquero, 1))
  const corte = Math.max(0, titulares - fijo.length)
  const arrancan = bolsa.slice(0, corte).sort((a, b) => (ATRAS_ADELANTE[a.posicion] ?? 2) - (ATRAS_ADELANTE[b.posicion] ?? 2))
  return [...fijo, ...arrancan, ...bolsa.slice(corte)]
}
