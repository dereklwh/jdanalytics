import { useNavigate } from 'react-router-dom'
import { DataTable } from '../../components/ui'
import { heatStyle } from '../../components/viz/heat'
import { formatMetric } from '../../utils/format'
import TeamLogo from '../discover/TeamLogo'
import { useNarrow } from '../discover/useNarrow'
import Sparkline from './Sparkline'
import { percentileIn } from './standings'

export default function StandingsTable({ rows, sort, onSort }) {
  const navigate = useNavigate()
  const narrow = useNarrow()
  const metric = (key, label, format, extra) => ({
    key, label, numeric: true, sortable: true, render: (t) => formatMetric(t[key], format), ...extra,
  })
  const heat = (key, format) => ({
    cellStyle: (t) => heatStyle(percentileIn(rows, key, t[key])),
    // Muted text loses contrast on a shaded cell.
    render: (t) => <span className="text-ink">{formatMetric(t[key], format)}</span>,
  })
  const columns = [
    {
      key: 'name',
      label: 'Team',
      strong: true,
      render: (t) => (
        <span className="inline-flex items-center gap-2 align-middle">
          <TeamLogo abbr={t.abbr} />
          <span className="max-md:hidden">{t.name}</span>
          <span className="md:hidden">{t.abbr ?? t.name}</span>
        </span>
      ),
    },
    { key: 'record', label: 'Record', numeric: true },
    metric('points', 'PTS', 'int', { strong: true }),
    metric('xgf_pct', <span className="normal-case">xG share</span>, 'pct1', heat('xgf_pct', 'pct1')),
    {
      key: 'trend_now',
      label: 'Last 10',
      numeric: true,
      sortable: true,
      render: (t) => (
        <span className="inline-flex items-center gap-2 align-middle">
          <Sparkline trend={t.trend} />
          <span className="w-12 text-right">{formatMetric(t.trend_now, 'pct1')}</span>
        </span>
      ),
    },
    metric('gf', 'GF/GP', 'dec2'),
    metric('ga', 'GA/GP', 'dec2', { firstDir: 'asc' }),
    metric('gax', <span className="normal-case">GAx</span>, 'signed1', heat('gax', 'signed1')),
    metric('gsax', <span className="normal-case">GSAx</span>, 'signed1', heat('gsax', 'signed1')),
    metric('pp', 'PP%', 'pct1'),
    metric('pk', 'PK%', 'pct1'),
  ]

  // On a phone only a couple of columns fit: the sorted one, then points and chance share.
  const first = [sort.key, 'points', 'xgf_pct']
  const rank = (c) => (c.key === 'name' ? -1 : first.includes(c.key) ? first.indexOf(c.key) : first.length)
  const shown = narrow ? [...columns].sort((a, b) => rank(a) - rank(b)) : columns

  const dir = sort.dir === 'asc' ? 1 : -1
  const sorted = [...rows].sort((a, b) =>
    (a[sort.key] == null) - (b[sort.key] == null) || dir * (a[sort.key] - b[sort.key]) || b.points - a.points)

  return (
    <DataTable
      columns={shown}
      rows={sorted}
      rank
      dense
      stickyFirst
      sort={sort}
      onSortChange={onSort}
      onRowClick={(t) => t.abbr && navigate(`/teams/${t.abbr}`)}
    />
  )
}
