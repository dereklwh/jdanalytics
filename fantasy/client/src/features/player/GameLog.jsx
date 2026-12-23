import { Button, DataTable, SectionHeader } from '../../components/ui'
import { useUrlState } from '../../hooks/useUrlState'
import { clock, formatMetric, shortDate } from '../../utils/format'

const SHORT = 10
const stat = (key, label, format) => ({
  key, label, numeric: true, render: (g) => (format ? formatMetric(g[key], format) : (g[key] ?? '-')),
})

export default function GameLog({ games, goalie }) {
  const { params, set } = useUrlState()
  const all = params.get('log') === 'all'
  const rows = [...games].reverse().slice(0, all ? undefined : SHORT).map((g) => ({
    ...g,
    id: g.game_id,
    save_pct: g.shots_faced ? 1 - g.goals_against / g.shots_faced : null,
  }))
  const columns = [
    { key: 'game_date', label: 'Date', render: (g) => shortDate(g.game_date) },
    { key: 'opponent_abbrev', label: 'Opp', render: (g) => `${g.home ? 'vs' : '@'} ${g.opponent_abbrev}` },
    ...(goalie
      ? [
          { key: 'decision', label: 'Dec', render: (g) => g.decision ?? '-' },
          stat('shots_faced', 'SA'), stat('goals_against', 'GA'), stat('save_pct', 'SV%', 'sv3'),
          stat('xga', 'xGA', 'dec2'), stat('gsax', 'GSAx', 'signed1'),
        ]
      : [stat('goals', 'G'), stat('assists', 'A'), stat('points', 'PTS'), stat('shots', 'SOG'), stat('attempts', 'Att'), stat('xg', 'xG', 'dec2'), stat('hd_chances', 'HD')]),
    { key: 'toi_seconds', label: 'TOI', numeric: true, render: (g) => clock(g.toi_seconds) },
  ]

  return (
    <section>
      <SectionHeader title="Game log" note="Newest first" />
      <DataTable columns={columns} rows={rows} dense stickyFirst label="Game log" />
      {games.length > SHORT && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => set('log', all ? null : 'all')}>
          {all ? 'Show fewer' : `Show all ${games.length} games`}
        </Button>
      )}
    </section>
  )
}
