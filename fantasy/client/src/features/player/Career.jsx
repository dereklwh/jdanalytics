import { DataTable, SectionHeader } from '../../components/ui'
import { formatMetric, seasonLabel } from '../../utils/format'

const stat = (key, label, format = 'int') => ({ key, label, numeric: true, render: (r) => formatMetric(r[key], format) })

const perGame = (r) => (r.points != null && r.games_played ? r.points / r.games_played : null)

// The whole NHL career, a traded season as one row per team. The total row shows only the
// official figures the API sends, never sums of the rows.
export default function Career({ career, goalie }) {
  const rows = [
    ...career.seasons.map((r, i) => ({ ...r, id: `${r.season_id}-${i}`, label: seasonLabel(r.season_id) })),
    ...(career.totals ? [{ ...career.totals, id: 'total', label: 'Total' }] : []),
  ].map((r) => ({ ...r, points_per_game: perGame(r) }))
  const columns = [
    { key: 'label', label: 'Season', strong: true },
    { key: 'team', label: 'Team', render: (r) => r.team ?? (r.id === 'total' ? '' : '-') },
    stat('games_played', 'GP'),
    ...(goalie
      ? [stat('wins', 'W'), stat('losses', 'L'), stat('ot_losses', 'OTL'), stat('save_pct', 'SV%', 'sv3'), stat('goals_against_average', 'GAA', 'dec2'), stat('shutouts', 'SO')]
      : [stat('goals', 'G'), stat('assists', 'A'), stat('points', 'PTS'), stat('plus_minus', '+/-'), stat('shots', 'SOG'), stat('points_per_game', 'P/GP', 'dec2')]),
  ]
  return (
    <section>
      <SectionHeader title="Career" note="NHL regular season" />
      <DataTable columns={columns} rows={rows} dense stickyFirst label="Career" />
    </section>
  )
}
