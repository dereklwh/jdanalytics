import { SegmentedControl } from '../../components/ui'
import { cx } from '../../components/ui/cx'
import { RESULTS, STRENGTHS } from './shots'

const VIEW_OPTIONS = [
  { value: 'shots', label: 'Shots' },
  { value: 'heat', label: 'Heat' },
  { value: 'zones', label: 'Zones' },
]

export function ViewSwitch({ view, set }) {
  return (
    <SegmentedControl
      label="Rink view"
      accent={false}
      options={VIEW_OPTIONS}
      value={view}
      onChange={(v) => set('view', v === 'shots' ? null : v)}
    />
  )
}

// The choices for a shot map. `types` lists shot types with their share of attempts.
export default function ShotFilters({ filters, set, types = [], goalie, inline = false }) {
  if (filters.view === 'heat') {
    return (
      <p className="text-label text-ink-muted">
        Heat counts every unblocked attempt, so the filters don&apos;t apply.
      </p>
    )
  }
  return (
    <div className={inline ? 'flex flex-wrap items-start gap-x-10 gap-y-3' : 'flex flex-col gap-3'}>
      <Choices label={goalie ? 'Outcome' : 'Result'} options={RESULTS} value={filters.result} onPick={(v) => set('result', v === 'all' ? null : v)} />
      <Choices label="Strength (shooter)" options={STRENGTHS} value={filters.strength} onPick={(v) => set('strength', v === 'all' ? null : v)} />
      {types.length > 0 && (
        <div role="group" aria-label="Shot type">
          <p className="text-caption text-ink-muted">Shot type</p>
          <div className={inline ? 'flex flex-wrap gap-x-4' : 'grid grid-cols-2 gap-x-6 lg:grid-cols-1'}>
            <Type picked={!filters.type} onClick={() => set('type', null)}>All types</Type>
            {types.map((t) => (
              <Type
                key={t.type}
                picked={filters.type === t.type}
                figure={t.share < 0.005 ? '<1%' : `${Math.round(t.share * 100)}%`}
                onClick={() => set('type', t.type)}
              >
                {t.type}
              </Type>
            ))}
          </div>
        </div>
      )}
      <label className="flex min-h-9 cursor-pointer items-center gap-2 text-label text-ink">
        <input
          type="checkbox"
          checked={filters.blocked}
          onChange={(e) => set('blocked', e.target.checked ? '1' : null)}
          className="size-4 accent-[var(--primary)]"
        />
        Include blocked attempts
      </label>
    </div>
  )
}

function Choices({ label, options, value, onPick }) {
  return (
    <div role="group" aria-label={label}>
      <p className="text-caption text-ink-muted">{label}</p>
      <div className="flex flex-wrap gap-x-4">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onPick(o.value)}
            className={cx(
              'min-h-9 cursor-pointer text-label underline-offset-8 hover:text-ink',
              o.value === value ? 'font-semibold text-ink underline decoration-2' : 'text-ink-muted',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function Type({ picked, figure, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onClick}
      className={cx(
        'flex min-h-9 cursor-pointer items-center justify-between gap-2 text-left text-label hover:text-ink lg:min-h-7',
        picked ? 'font-semibold text-ink' : 'text-ink-muted',
      )}
    >
      <span className={cx('first-letter:uppercase', picked && 'underline decoration-2 underline-offset-4')}>{children}</span>
      <span className="tabular-nums">{figure}</span>
    </button>
  )
}
