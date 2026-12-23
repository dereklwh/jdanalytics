import { Link } from 'react-router-dom'
import { Button, DataTable, SectionHeader } from '../../components/ui'
import { heatStyle } from '../../components/viz/heat'
import { formatMetric } from '../../utils/format'
import { useUrlState } from '../../hooks/useUrlState'
import { initialled } from '../discover/leaders'

const TOP = 10

const playerColumn = (suffix) => ({
  key: 'name',
  label: 'Player',
  render: (p) => (
    <Link to={`/players/${p.id}${suffix}`} className="block max-w-28 truncate rounded-sm font-semibold text-ink hover:underline sm:max-w-64">
      <span className="sm:hidden">{initialled(p.name)}</span>
      <span className="max-sm:hidden">{p.name}</span>
    </Link>
  ),
})

export default function Drivers({ abbr, drivers, season, suffix }) {
  const all = `/players?team=${abbr}${suffix && `&season=${season}`}`
  const goalies = drivers.filter((p) => p.position_group === 'G')
  const skaters = drivers.filter((p) => p.position_group !== 'G')
  return (
    <section>
      <SectionHeader
        title="Who drives it"
        note={`Games for ${abbr} only`}
        action={<Link to={all} className="text-label font-semibold text-link hover:underline">All {abbr} players</Link>}
      />
      {drivers.length ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          <Table
            suffix={suffix}
            id="sk"
            rows={skaters}
            start="points"
            metrics={[
              ['games_played', 'GP', 'int'],
              ['points', 'PTS', 'int'],
              ['xg', 'xG', 'dec1'],
              ['gax', 'GAx', 'signed1', true],
            ]}
          />
          <Table suffix={suffix} id="gl" rows={goalies} start="gsax" metrics={[['games_played', 'GP', 'int'], ['gsax', 'GSAx', 'signed1', true]]} />
        </div>
      ) : (
        <p className="text-body text-ink-muted">No games played yet.</p>
      )}
    </section>
  )
}

// `id` keeps each table's sort and length apart in the URL: sk, skdir, skall.
function Table({ id, rows, metrics, start, suffix }) {
  const { params, patch: setParams } = useUrlState()
  const sort = {
    key: metrics.some(([key]) => key === params.get(id)) ? params.get(id) : start,
    dir: params.get(`${id}dir`) === 'asc' ? 'asc' : 'desc',
  }
  const all = params.get(`${id}all`) === '1'
  const setSort = ({ key, dir }) => setParams({ [id]: key === start ? '' : key, [`${id}dir`]: dir === 'asc' ? 'asc' : '' })
  const reach = (key) => Math.max(...rows.map((r) => Math.abs(r[key] ?? 0)), 1)
  const columns = [
    playerColumn(suffix),
    ...metrics.map(([key, label, format, diverging]) => ({
      key,
      label: <span className="normal-case">{label}</span>,
      numeric: true,
      sortable: true,
      cellStyle: diverging ? (p) => (p[key] == null ? undefined : heatStyle(50 + (p[key] / reach(key)) * 50)) : undefined,
      render: (p) => <span className="text-ink">{formatMetric(p[key], format)}</span>,
    })),
  ]
  const sign = sort.dir === 'asc' ? 1 : -1
  const sorted = [...rows].sort((a, b) => (a[sort.key] == null) - (b[sort.key] == null) || sign * (a[sort.key] - b[sort.key]))

  return (
    <div className="min-w-0">
      <DataTable columns={columns} rows={all ? sorted : sorted.slice(0, TOP)} dense sort={sort} onSortChange={setSort} />
      {rows.length > TOP && (
        <Button variant="ghost" size="sm" className="mt-2" aria-expanded={all} onClick={() => setParams({ [`${id}all`]: all ? '' : '1' })}>
          {all ? `Show top ${TOP}` : `Show all ${rows.length}`}
        </Button>
      )}
    </div>
  )
}
