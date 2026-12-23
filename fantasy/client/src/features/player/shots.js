export const VIEWS = ['shots', 'heat', 'zones']
export const RESULTS = [
  { value: 'all', label: 'All' },
  { value: 'goal', label: 'Goals' },
  { value: 'save', label: 'Saved' },
  { value: 'miss', label: 'Missed' },
]
export const STRENGTHS = [
  { value: 'all', label: 'All' },
  { value: 'ev', label: 'Even' },
  { value: 'pp', label: 'Power play' },
  { value: 'sh', label: 'Short-handed' },
]

// The filter choices held in the URL, with anything unknown read as "all".
export function readFilters({ params, pick }) {
  return {
    view: pick('view', VIEWS),
    result: pick('result', RESULTS.map((r) => r.value)),
    strength: pick('strength', STRENGTHS.map((s) => s.value)),
    type: params.get('type'),
    blocked: params.get('blocked') === '1',
  }
}

// Heat compares every unblocked attempt with the league, so the other filters don't apply to it.
export function filterShots(shots, { view, result, strength, type, blocked }) {
  if (view === 'heat') return shots.filter((s) => s.result !== 'block')
  return shots.filter((s) =>
    (blocked || s.result !== 'block')
    && (result === 'all' || s.result === result)
    && (strength === 'all' || s.strength === strength)
    && (!type || s.type === type))
}

export function shotTypes(shots) {
  const counts = new Map()
  for (const s of shots) {
    if (s.type) counts.set(s.type, (counts.get(s.type) ?? 0) + 1)
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  return [...counts].sort((a, b) => b[1] - a[1]).map(([type, n]) => ({ type, share: n / total }))
}

export function shotSummary(shots, goalie) {
  if (!shots.length) return 'No attempts match these filters.'
  const goals = shots.filter((s) => s.result === 'goal').length
  const rated = shots.filter((s) => s.xg != null)
  const xg = rated.length ? `, ${rated.reduce((t, s) => t + s.xg, 0).toFixed(1)} expected` : ''
  const attempts = `${shots.length.toLocaleString('en-US')} ${shots.length === 1 ? 'attempt' : 'attempts'}`
  return `${attempts}${goalie ? ' faced' : ''}. ${goals} ${goals === 1 ? 'goal' : 'goals'}${goalie ? ' allowed' : ''}${xg}.`
}
