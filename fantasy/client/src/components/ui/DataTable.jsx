import { useState } from 'react'
import { cx } from './cx'

function compare(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a ?? '').localeCompare(String(b ?? ''))
}

export default function DataTable({
  columns = [],
  rows = [],
  rank,
  rankStart = 1,
  defaultSort,
  sort: controlledSort,
  onSortChange,
  highlightKey,
  onRowClick,
  caption,
  className,
  dense = false,
  stickyFirst = false,
  label,
}) {
  const [inner, setInner] = useState({ key: defaultSort?.key, dir: defaultSort?.dir ?? 'desc' })
  const controlled = controlledSort != null
  const sort = controlled ? controlledSort : inner

  // Controlled sort means the parent already ordered the rows (e.g. server-side).
  const ordered = controlled || !sort.key
    ? rows
    : [...rows].sort((a, b) => {
        const empty = (a[sort.key] == null) - (b[sort.key] == null)
        if (empty) return empty
        const r = compare(a[sort.key], b[sort.key])
        return sort.dir === 'asc' ? r : -r
      })

  const toggle = (col) => {
    if (!col.sortable) return
    const firstDir = col.firstDir ?? (col.numeric ? 'desc' : 'asc')
    const flipped = sort.dir === 'desc' ? 'asc' : 'desc'
    const next = { key: col.key, dir: sort.key === col.key ? flipped : firstDir }
    if (!controlled) setInner(next)
    onSortChange?.(next)
  }

  const activate = (e, row) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onRowClick(row)
    }
  }

  // On narrow screens the rank and first column stay put while the rest scrolls sideways.
  const stick = (i) => stickyFirst && i === 0 && cx('max-md:sticky max-md:z-1 max-md:border-r max-md:border-border', rank ? 'max-md:left-10' : 'max-md:left-0')
  const stickRank = stickyFirst && 'max-md:sticky max-md:left-0 max-md:z-1'
  const pad = dense ? 'py-1.5' : 'py-3'

  return (
    <div className={cx('w-full overflow-x-auto rounded-lg border border-border bg-surface', className)}>
      <table aria-label={label} className="w-full border-collapse text-table text-ink-muted">
        {caption && <caption className="p-2 px-3 text-left text-caption text-ink-muted [caption-side:bottom]">{caption}</caption>}
        <thead>
          <tr>
            {rank && <th scope="col" className={cx('w-10 bg-surface-sunken px-3 py-2 text-left font-display text-[11px] leading-4 font-bold tracking-[0.08em] uppercase whitespace-nowrap text-ink-muted', stickRank)}>#</th>}
            {columns.map((c, i) => {
              const on = sort.key === c.key
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={cx(
                    'bg-surface-sunken px-3 py-2 font-display text-[11px] leading-4 font-bold tracking-[0.08em] uppercase whitespace-nowrap',
                    c.numeric ? 'text-right' : 'text-left',
                    on ? 'text-ink' : 'text-ink-muted',
                    stick(i),
                  )}
                >
                  {c.sortable ? (
                    <button
                      type="button"
                      onClick={() => toggle(c)}
                      className={cx('inline-flex cursor-pointer items-center gap-1 rounded-sm', c.numeric && 'flex-row-reverse')}
                    >
                      {c.label}
                      <span className="text-[9px] opacity-80" aria-hidden="true">
                        {on ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}
                      </span>
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {ordered.map((row, i) => {
            const hl = highlightKey != null && row[highlightKey.field] === highlightKey.value
            return (
              <tr
                key={row.id ?? i}
                role={onRowClick ? 'link' : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => activate(e, row) : undefined}
                className={cx(
                  'border-t border-border',
                  hl ? 'bg-volt-soft text-ink' : 'bg-surface transition-colors hover:bg-volt-soft hover:text-ink',
                  onRowClick && 'cursor-pointer focus-visible:bg-volt-soft focus-visible:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus',
                )}
              >
                {rank && <td className={cx('w-10 bg-inherit px-3 whitespace-nowrap tabular-nums', pad, stickRank)}>{rankStart + i}</td>}
                {columns.map((c, j) => (
                  <td
                    key={c.key}
                    style={c.cellStyle?.(row)}
                    className={cx(
                      'px-3 whitespace-nowrap',
                      pad,
                      stick(j) && cx('bg-inherit', stick(j)),
                      c.numeric && 'text-right tabular-nums',
                      (c.strong || isSortedBy(sort, c)) && 'font-semibold text-ink',
                    )}
                  >
                    {c.render ? c.render(row) : row[c.key]}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const isSortedBy = (sort, c) => c.sortable && sort.key === c.key
