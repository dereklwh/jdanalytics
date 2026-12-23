import { DataTable, SectionHeader } from '../../components/ui'
import { clock, formatMetric } from '../../utils/format'
import { split } from './games'

const col = (key, label, format) => ({
  key, label, numeric: true, render: (r) => (format ? formatMetric(r[key], format) : (r[key] ?? '-')),
})

export default function Splits({ games, goalie, officialSavePct }) {
  const rows = [
    ['Home', games.filter((g) => g.home)],
    ['Away', games.filter((g) => !g.home)],
    ['Last 10', games.slice(-10)],
    ['Season', games],
  ].map(([label, list]) => ({ id: label, label, ...split(list, goalie) }))
  // The NHL's season figure isn't always 1 - GA/SA; match the one shown up top.
  if (officialSavePct != null) rows[rows.length - 1].savePct = officialSavePct
  const columns = [
    { key: 'label', label: 'Split', strong: true },
    col('gp', 'GP'),
    ...(goalie
      ? [col('faced', 'SA'), col('against', 'GA'), col('savePct', 'SV%', 'sv3'), col('gaa', 'GAA', 'dec2'), col('gsax', 'GSAx', 'signed1')]
      : [
          col('goals', 'G'), col('assists', 'A'), col('points', 'PTS'), col('xg', 'xG', 'dec1'), col('shots', 'SOG'),
          { key: 'toiPerGame', label: 'TOI/GP', numeric: true, render: (r) => clock(r.toiPerGame) },
          // Only for players who take draws.
          ...(rows[rows.length - 1].faceoffs ? [col('faceoffPct', 'FO%', 'pct1')] : []),
        ]),
  ]
  return (
    <section>
      <SectionHeader title="Splits" />
      <DataTable columns={columns} rows={rows} dense stickyFirst label="Splits" />
    </section>
  )
}
