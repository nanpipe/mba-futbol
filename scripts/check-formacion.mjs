// npm run check:formacion — formaciones, sorteo y reemplazo en la alineación.
import assert from 'node:assert/strict'
import { FORMACIONES, lineasDe, titularesDe, formacionPara, ordenar, acomodar, insertar, repartir, sortear, ubicar } from '../src/lib/formacion.ts'
import { planearAlineacion } from '../src/lib/planAlineacion.ts'

for (const [n, lista] of Object.entries(FORMACIONES)) for (const f of lista) assert.equal(titularesDe(f), Number(n), f)
for (const mala of ['', '4', '0-4', '1-1', '6-6', '2-3-1-1-1', '2-3-1 ', null, 5]) assert.equal(lineasDe(mala), null, String(mala))
assert.equal(titularesDe(formacionPara(2)), 5)
assert.equal(titularesDe(formacionPara(6.5)), 6)
assert.equal(titularesDe(formacionPara(20)), 11)

const g = ids => ids.split('').map(id => ({ id, posicion: 'medio' }))
const ids = l => l.map(x => x.id).join('')
assert.equal(ids(ordenar(g('abcd'), ['d', 'x', 'b'])), 'dbac')
assert.equal(ids(ordenar(g('abc'), null)), 'abc')

for (let i = 0; i < 200; i++) {
  const s = sortear(g('abcdefgh'), '2-2', true)
  assert.equal(s[0].id, 'a')
  assert.equal([...ids(s)].sort().join(''), 'abcdefgh')
}
const conPortero = sortear([{ id: 'x', posicion: 'delantero' }, { id: 'p', posicion: 'portero' }], '2-2', false)
assert.equal(conPortero[0].id, 'p')
for (let i = 0; i < 100; i++) assert.equal(sortear([...g('abcdefg'), { id: 'p', posicion: 'portero' }], '2-2', false)[0].id, 'p')

// Cada quien en su posición: d defensa, m medio, f delantero, p portero, c cualquiera.
const POS = { d: 'defensa', m: 'medio', f: 'delantero', p: 'portero', c: 'cualquiera' }
const e = t => t.split(' ').filter(Boolean).map(id => ({ id, posicion: POS[id[0]] }))
const ver = l => l.map(x => x?.id ?? '_').join(' ')
assert.equal(ver(acomodar(e('f1 m1 d1 p1 m2 d2'), '2-2-1', false)), 'p1 d1 d2 m1 m2 f1')
assert.equal(ver(acomodar(e('f1 f2 f3 m1 d1 d2 p1 m2'), '2-2-1', false)), 'p1 d1 d2 m1 m2 f1 f2 f3')
assert.equal(ver(acomodar(e('f1 p1 d1'), '2-2-1', true)), 'f1 d1 p1')
// La segunda posición también cuenta: el que es medio y delantero va arriba si abajo ya hay dos medios.
assert.equal(ver(acomodar([{ id: 'x', posicion: 'medio', posiciones: ['medio', 'delantero'] }, ...e('m1 m2 d1 d2 p1')], '2-2-1', false)), 'p1 d1 d2 m2 m1 x')
// Incompleto: el hueco queda donde no hay nadie de esa posición.
assert.equal(ver(ubicar(e('f1'), '2-2-1', false)), '_ _ _ _ _ f1')
assert.equal(ver(ubicar(e('d1 m1 f1'), '2-2-1', false)), '_ d1 _ m1 _ f1')
assert.equal(ver(ubicar(e('f1 d1'), '2-2-1', true)), 'f1 d1 _ _ _ _')
assert.equal(ver(ubicar(e('f1 d1 m1 m2 p1'), '2-2', false)), 'f1 d1 m1 m2 p1')
assert.equal(ver(insertar(e('d1 f1'), e('m1')[0], false)), 'd1 m1 f1')
{
  const r = repartir(e('d1 d2 m1 m2 m3 m4 f1 f2 p1 p2'), [[], []])
  for (const l of r) assert.equal(l.map(x => x.id[0]).sort().join(''), 'dfmmp')
}

// Repartir: tamaños parejos, porteros separados, nadie se pierde ni se mueve de donde estaba.
for (let i = 0; i < 300; i++) {
  const n = 2 + (i % 5), gente = Array.from({ length: i % 23 }, (_, k) => ({ id: `g${k}`, posicion: k < n ? 'portero' : 'medio' }))
  const antes = Array.from({ length: n }, () => [])
  if (i % 2) antes[0].push({ id: 'ya', posicion: 'medio' })
  const r = repartir(gente, antes)
  assert.deepEqual(r.flat().map(p => p.id).sort(), [...gente, ...antes.flat()].map(p => p.id).sort())
  const tam = r.map(e => e.length)
  assert.ok(Math.max(...tam) - Math.min(...tam) <= 1 || gente.length < n, tam.join())
  if (gente.length >= n) for (const e of r) assert.equal(e.filter(p => p.posicion === 'portero').length, 1)
  if (i % 2) assert.equal(r[0][0].id, 'ya')
}

// Reemplazo: el que entra toma el puesto exacto; el invitado (i) no se toca.
const equipo = (id, alineacion, portero_fijo = false) => ({ id, color: id === 'A' ? 'blanco' : 'negro', portero_fijo, alineacion })
const m = (equipo_id, ...ps) => ps.map(p => ({ player_id: p, equipo_id, username: p }))
const c = (...ps) => ps.map(p => ({ player_id: p, username: p }))
let plan = planearAlineacion([equipo('A', ['a', 'b', 'i'], true), equipo('B', ['c', 'd'])], [...m('A', 'a', 'b'), ...m('B', 'c', 'd')], c('b', 'c', 'd', 'n'))
assert.deepEqual(plan.equipos.get('A'), { portero_fijo: false, alineacion: ['n', 'b', 'i'] })
assert.equal(plan.cambios[0].eraPorteroFijo, true)
assert.equal(plan.equipos.has('B'), false)
plan = planearAlineacion([equipo('A', ['a', 'b']), equipo('B', ['c'])], [...m('A', 'a', 'b'), ...m('B', 'c')], c('b', 'c'))
assert.deepEqual(plan.equipos.get('A').alineacion, ['b'])
plan = planearAlineacion([equipo('A', ['a', 'b']), equipo('B', null)], [...m('A', 'a', 'b'), ...m('B', 'c')], c('a', 'b', 'c', 'n'))
assert.equal(plan.sueltos[0].equipo_id, 'B')
assert.equal(plan.equipos.get('B').alineacion, null)
console.log('formación: bien')
