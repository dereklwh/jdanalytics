import { teamAbbrFromName } from '../../utils/teamColors'

export const SORTS = ['points', 'gf', 'ga', 'xgf_pct', 'trend_now', 'gax', 'gsax', 'pp', 'pk']

const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const share = (v) => (num(v) == null ? null : num(v) > 1 ? num(v) / 100 : num(v))

export function toRows(standings) {
  return standings.map((t) => {
    const abbr = t.team_abbrev || teamAbbrFromName(t.team_full_name)
    const trend = t.trend ?? []
    return {
      id: abbr ?? t.team_full_name,
      abbr,
      name: t.team_full_name,
      record: t.wins == null ? '-' : `${t.wins}-${t.losses}-${t.ot_losses}`,
      points: num(t.points),
      gf: num(t.goals_for_per_game),
      ga: num(t.goals_against_per_game),
      xgf_pct: num(t.metrics?.xgf_pct),
      gax: num(t.metrics?.gax),
      gsax: num(t.metrics?.gsax),
      trend,
      trend_now: trend.length ? trend[trend.length - 1].xgf_pct : null,
      pp: share(t.power_play_pct),
      pk: share(t.penalty_kill_pct),
    }
  })
}

// Where a value sits among the 32 teams, 0-100 with 100 best, for heat shading.
export function percentileIn(rows, key, value) {
  if (value == null) return null
  const values = rows.map((r) => r[key]).filter((v) => v != null)
  if (values.length < 2) return null
  return (values.filter((v) => v < value).length / (values.length - 1)) * 100
}
