import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const bundle = readFileSync(resolve(here, '../../../design/components/bundle.js'), 'utf8')

// bundle.js declares both tables as one-line object literals: `var SCOUT = {...};` and `var SCOUT_ROLE = {...};`.
const literal = (name) => {
  const line = bundle.split('\n').find((l) => l.trim().startsWith(`var ${name} = {`))
  if (!line) throw new Error(`${name} not found in design/components/bundle.js`)
  return line.slice(line.indexOf('{'), line.lastIndexOf('}') + 1)
}

const states = JSON.parse(literal('SCOUT'))
// SCOUT_ROLE uses JS object syntax (bare keys, single quotes), so read its pairs directly.
const roles = Object.fromEntries([...literal('SCOUT_ROLE').matchAll(/(\w+):\s*'([^']+)'/g)].map((m) => [m[1], m[2]]))

const out = [
  '// Generated from design/components/bundle.js (JDA.Scout) by scripts/build-scout.mjs. Path data is the brand drawing: do not edit by hand.',
  `export const SCOUT_ROLE_COLORS = { ${Object.entries(roles).map(([k, v]) => `"${k}": '${v}'`).join(', ')} }`,
  '',
  `export const SCOUT_STATES = ${JSON.stringify(states, null, 1)}`,
  '',
].join('\n')

writeFileSync(resolve(here, '../src/components/ui/scoutStates.js'), out)
console.log(`scoutStates.js: ${Object.keys(states).length} states (${Object.keys(states).join(', ')})`)
