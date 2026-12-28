// npm run check:formacion — formaciones, sorteo y reemplazo en la alineación.
import assert from 'node:assert/strict'
import { FORMACIONES, lineasDe, titularesDe, formacionPara, ordenar, sortear } from '../src/lib/formacion.ts'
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
  const s = sortear(g('abcdefgh'), 5, true)
  assert.equal(s[0].id, 'a')
  assert.equal([...ids(s)].sort().join(''), 'abcdefgh')
}
const conPortero = sortear([{ id: 'x', posicion: 'delantero' }, { id: 'p', posicion: 'portero' }], 5, false)
assert.equal(conPortero[0].id, 'p')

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
