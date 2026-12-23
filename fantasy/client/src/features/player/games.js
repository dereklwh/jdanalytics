export const WINDOWS = ['10', '5', '20']

const n = (v) => v ?? 0
const sum = (rows, key) => rows.reduce((t, r) => t + n(r[key]), 0)

// Average per game over the last `size` games, from the first full window on. A game with no
// figure is left out of its window rather than counted as zero.
export function rolling(games, key, size) {
  return games.slice(size - 1).map((game, i) => {
    const known = games.slice(i, i + size).filter((g) => g[key] != null)
    return { date: game.game_date, value: known.length ? sum(known, key) / known.length : null }
  })
}

export const seasonAverage = (games, key) => {
  const known = games.filter((g) => g[key] != null)
  return known.length ? sum(known, key) / known.length : null
}

// One split row. Rates come from summed parts, never from averaging per-game rates.
export function split(games, goalie) {
  const gp = games.length
  const toi = sum(games, 'toi_seconds')
  const known = (key) => (games.some((g) => g[key] != null) ? sum(games, key) : null)
  if (goalie) {
    const faced = known('shots_faced')
    const against = known('goals_against')
    return {
      gp,
      faced,
      against,
      savePct: faced ? 1 - against / faced : null,
      gaa: toi ? (against * 3600) / toi : null,
      gsax: known('gsax'),
    }
  }
  const draws = sum(games, 'faceoffs')
  return {
    gp,
    faceoffs: draws,
    faceoffPct: draws ? sum(games, 'faceoff_wins') / draws : null,
    goals: known('goals'),
    assists: known('assists'),
    points: known('points'),
    xg: known('xg'),
    shots: known('shots'),
    toiPerGame: gp ? toi / gp : null,
  }
}
