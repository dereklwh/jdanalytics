import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const tokens = JSON.parse(readFileSync(resolve(here, '../../../design/tokens.json'), 'utf8'))

const resolveAlias = (v) => v.replace(/^\{(.+)\}$/, 'var(--$1)')

const themed = (theme, list) =>
  list.map((t) => `  --${t.name}: ${resolveAlias(t.value[theme])};`)

const flat = (list) => list.map((t) => `  --${t.name}: ${t.value};`)

const radii = tokens.radius.tokens
const shadows = tokens.shadow.tokens
const colors = tokens.color.tokens

const css = [
  '/* Generated from design/tokens.json by scripts/build-tokens.mjs. Do not edit. */',
  '',
  ...tokens.type.fonts.map((f) =>
    [
      '@font-face {',
      `  font-family: "${f.family}";`,
      `  font-style: ${f.style};`,
      `  font-weight: ${f.weight};`,
      '  font-display: swap;',
      `  src: url("../assets/fonts/${basename(f.file)}") format("woff2");`,
      '}',
      '',
    ].join('\n'),
  ),
  ':root {',
  '  color-scheme: light;',
  ...themed('light', colors),
  ...flat(tokens.spacing.tokens),
  ...flat(radii),
  ...themed('light', shadows),
  `  --font-display: ${tokens.type.families.display};`,
  `  --font-text: ${tokens.type.families.text};`,
  '}',
  '',
  '[data-theme="dark"] {',
  '  color-scheme: dark;',
  ...themed('dark', colors),
  ...themed('dark', shadows),
  '}',
  '',
].join('\n')

const out = resolve(here, '../src/styles/tokens.css')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, css)
