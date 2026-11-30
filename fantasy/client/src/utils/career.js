const n = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? 0 : Number(v))
const sum = (rows, key) => rows.reduce((t, r) => t + n(r[key]), 0)

// Totals across the stored seasons. Rates are recomputed from their parts, never averaged.
export function careerTotals(rows, isGoalie) {
  const gp = sum(rows, 'games_played')
  if (isGoalie) {
    const shots = sum(rows, 'shots_against')
    const toi = sum(rows, 'toi')
    return {
      games_played: gp,
      wins: sum(rows, 'wins'),
      losses: sum(rows, 'losses'),
      ot_losses: sum(rows, 'ot_losses'),
      shutouts: sum(rows, 'shutouts'),
      save_pct: shots ? sum(rows, 'saves') / shots : null,
      // toi is in seconds: GAA = goals against per 60 minutes.
      goals_against_average: toi ? (sum(rows, 'goals_against') * 3600) / toi : null,
    }
  }
  const points = sum(rows, 'points')
  return {
    games_played: gp,
    goals: sum(rows, 'goals'),
    assists: sum(rows, 'assists'),
    points,
    plus_minus: sum(rows, 'plus_minus'),
    points_per_game: gp ? points / gp : null,
  }
}
