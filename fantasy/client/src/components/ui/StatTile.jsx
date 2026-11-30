import AnimatedNumber from './AnimatedNumber'
import DeltaChip from './DeltaChip'
import { cx } from './cx'

export default function StatTile({
  label, value, unit, delta, deltaDirection, deltaLabel, deltaFormat, lowerIsBetter, highlight, className,
}) {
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
        {typeof value === 'number' || typeof value === 'string' ? <AnimatedNumber value={value} /> : value}
        {unit && <span className="ml-1 font-display text-[16px] leading-4 font-medium text-ink-muted">{unit}</span>}
      </div>
      {delta != null && (
        <div className="flex items-center gap-2 text-caption text-ink-muted">
          <DeltaChip delta={delta} direction={deltaDirection} format={deltaFormat} lowerIsBetter={lowerIsBetter} />
          {deltaLabel && <span>{deltaLabel}</span>}
        </div>
      )}
    </div>
  )
}
