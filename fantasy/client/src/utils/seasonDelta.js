const MIN_GP = 10

const num = (v) => (v == null || v === '' ? null : Number(v))

// Compare a stat with the same player's previous season, in a form that is fair mid-season:
// counting stats as % change in per-game rate, rate stats as an absolute difference.
export function seasonDelta(cur, prev, field, kind) {
  const gp = num(cur?.games_played)
  const prevGp = num(prev?.games_played)
  if (!gp || !prevGp || gp < MIN_GP || prevGp < MIN_GP) return null

  const a = num(cur[field])
  const b = num(prev[field])
  if (a == null || b == null || Number.isNaN(a) || Number.isNaN(b)) return null

  if (kind === 'perGame') {
    const before = b / prevGp
    if (before === 0) return null
    return { delta: Math.round(((a / gp - before) / before) * 100), format: (v) => `${v}%` }
  }
  const digits = field === 'save_pct' ? 3 : 2
  const diff = Number((a - b).toFixed(digits))
  const format = field === 'save_pct' ? (v) => v.toFixed(3).replace(/^0/, '') : (v) => v.toFixed(digits)
  return { delta: diff, format }
}
