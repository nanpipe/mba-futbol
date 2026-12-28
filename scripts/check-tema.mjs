// globals.css y derivarTokens(TEMA_DEFAULT) tienen que decir lo mismo, y todo
// color que pueda elegir un admin tiene que quedar legible en los cuatro fondos.
import fs from 'node:fs'
import { TEMA_DEFAULT, FONDOS, MUESTRAS_PRIMARIO, MUESTRAS_ACENTO, derivarTokens, contraste } from '../src/lib/tema.ts'

const css = fs.readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8')
const fallas = []
for (const [k, v] of Object.entries(derivarTokens(TEMA_DEFAULT))) {
  const real = css.match(new RegExp(`^\\s*${k}:\\s*(#[0-9a-f]{6})`, 'mi'))?.[1]
  if (real !== v) fallas.push(`${k}: globals.css ${real} · tema.ts ${v}`)
}
for (const primario of [...MUESTRAS_PRIMARIO, '#000000', '#0000ff', '#7f1d1d', '#808080'])
  for (const acento of MUESTRAS_ACENTO) for (const fondo of Object.keys(FONDOS)) {
    const t = derivarTokens({ primario, acento, fondo })
    for (const [texto, sobre, min] of [
      ['--on-primary', '--primary', 4.5], ['--primary', '--bg-elevated', 4.5], ['--primary', '--nav', 4.5],
      ['--accent', '--bg-elevated', 4.5], ['--text-muted', '--bg-elevated', 4.5], ['--text-dim', '--bg-elevated', 4.5],
      ['--border-light', '--bg-elevated', 3],
    ]) if (contraste(t[texto], t[sobre]) < min) fallas.push(`${primario}/${fondo}: ${texto} sobre ${sobre} ${contraste(t[texto], t[sobre]).toFixed(2)}`)
  }
if (fallas.length) { console.error([...new Set(fallas)].join('\n')); process.exit(1) }
console.log('Tema: globals.css coincide y todos los colores se leen.')
