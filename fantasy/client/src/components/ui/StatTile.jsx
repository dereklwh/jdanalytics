import { cx } from './cx'

const DELTA = {
  up: 'bg-positive-soft text-positive',
  down: 'bg-negative-soft text-negative',
  flat: 'bg-surface-sunken text-ink-muted',
}

function direction(delta, given) {
  if (typeof delta === 'number') return delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'
  return given ?? 'flat'
}

function deltaText(delta) {
  if (typeof delta !== 'number') return delta
  return `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${Math.abs(delta)}`
}

export default function StatTile({ label, value, unit, delta, deltaDirection, deltaLabel, highlight, className }) {
  const dir = delta == null ? null : direction(delta, deltaDirection)
  return (
    <div
      className={cx(
        'flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-surface p-4',
        highlight && 'shadow-[inset_0_3px_0_var(--volt-strong)]',
        className,
      )}
    >
      <div className="text-overline text-ink-muted">{label}</div>
      <div className="text-stat-xl tabular-nums text-ink">
        {value}
        {unit && <span className="ml-1 font-display text-[16px] leading-4 font-medium text-ink-muted">{unit}</span>}
      </div>
      {delta != null && (
        <div className="flex items-center gap-2 text-caption text-ink-muted">
          <span className={cx('inline-flex h-5 items-center rounded-sm px-1.5 text-caption font-semibold tabular-nums', DELTA[dir])}>
            {dir === 'up' ? '▲ ' : dir === 'down' ? '▼ ' : ''}
            {deltaText(delta)}
          </span>
          {deltaLabel && <span>{deltaLabel}</span>}
        </div>
      )}
    </div>
  )
}
