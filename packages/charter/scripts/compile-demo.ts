import { readFileSync } from 'node:fs'
import { parseCharter } from '../src/schema.js'
import { compile } from '../src/compile.js'
import { emitContrastReport } from '../src/css.js'

const charter = parseCharter(
  JSON.parse(readFileSync(new URL('../examples/northwind.charter.json', import.meta.url), 'utf8')),
)
const compiled = compile(charter)
console.log(emitContrastReport(compiled))
console.log('\nstructural problems:', compiled.problems.length ? compiled.problems : 'none')
