import { Link } from 'react-router-dom'
import { Button, DataTable } from '../../components/ui'
import { heatStyle } from '../../components/viz/heat'
import { formatValue, initialled, shortLabel, valueOf } from './leaders'
import { useNarrow } from './useNarrow'

export const PAGE_SIZE = 50

const nameColumn = (suffix) => ({
  key: 'name',
  label: 'Player',
  render: (p) => (
    <span className="flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5">
      <Link to={`/players/${p.id}${suffix}`} className="max-w-36 rounded-sm font-semibold text-ink hover:underline max-sm:whitespace-normal sm:max-w-56 sm:truncate">
        <span className="sm:hidden">{initialled(p.name)}</span>
        <span className="max-sm:hidden">{p.name}</span>
      </Link>
      <span className="text-caption text-ink-muted">
        {p.team} {p.position}
        {!p.qualified && <span className="ml-1.5 rounded-sm bg-surface-sunken px-1">early</span>}
      </span>
    </span>
  ),
})

const column = (meta) => ({
  key: meta.id,
  label: <span className="normal-case">{shortLabel(meta)}</span>,
  numeric: true,
  sortable: true,
  firstDir: meta.lower_is_better ? 'asc' : 'desc',
  cellStyle: meta.counting || meta.neutral ? undefined : (p) => heatStyle(p.percentiles?.[meta.id]),
  render: (p) => <span className="text-ink">{formatValue(valueOf(p, meta.id), meta)}</span>,
})

export default function LeaderTable({ players, counts, metrics, suffix, sort, onSort, page, onPage }) {
  const pages = Math.max(1, Math.ceil(players.length / PAGE_SIZE))
  const current = Math.min(page, pages)
  const start = (current - 1) * PAGE_SIZE
  const narrow = useNarrow()
  // Ice time is context, so it sits after the metrics and doesn't push them off the screen.
  const toi = counts.filter((c) => c.id === 'toi_gp')
  let numbers = [...counts.filter((c) => c.id !== 'toi_gp'), ...metrics, ...toi]
  // On a phone the sorted number sits beside the name, where it can be seen.
  if (narrow) numbers = [...numbers.filter((c) => c.id === sort.key), ...numbers.filter((c) => c.id !== sort.key)]
  const columns = [nameColumn(suffix), ...numbers.map(column)]

  return (
    <>
      <DataTable
        className="mt-3"
        columns={columns}
        rows={players.slice(start, start + PAGE_SIZE)}
        rank
        rankStart={start + 1}
        sort={sort}
        onSortChange={onSort}
        dense
        stickyFirst
      />
      <nav aria-label="Pages" className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-caption text-ink-muted tabular-nums">
          {start + 1} to {Math.min(start + PAGE_SIZE, players.length)} of {players.length.toLocaleString('en-US')}
        </p>
        {pages > 1 && (
          <div className="flex items-center gap-3">
            <Button variant="secondary" size="sm" disabled={current === 1} onClick={() => onPage(current - 1)}>Previous</Button>
            <span className="text-caption text-ink-muted tabular-nums">Page {current} of {pages}</span>
            <Button variant="secondary" size="sm" disabled={current === pages} onClick={() => onPage(current + 1)}>Next</Button>
          </div>
        )}
      </nav>
    </>
  )
}
