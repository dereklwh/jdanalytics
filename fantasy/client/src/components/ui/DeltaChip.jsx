import { cx } from './cx'

const TONE = {
  good: 'bg-positive-soft text-positive',
  bad: 'bg-negative-soft text-negative',
  flat: 'bg-surface-sunken text-ink-muted',
}

function direction(delta, given) {
  if (typeof delta === 'number') return delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'
  return given ?? 'flat'
}

function text(delta, format) {
  if (typeof delta !== 'number') return delta
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±'
  return `${sign}${format ? format(Math.abs(delta)) : Math.abs(delta)}`
}

// Signed change with an arrow. lowerIsBetter flips the colour, not the arrow (e.g. GAA going down is good).
export default function DeltaChip({ delta, direction: given, format, lowerIsBetter, className }) {
  const dir = direction(delta, given)
  const tone = dir === 'flat' ? 'flat' : (dir === 'up') !== Boolean(lowerIsBetter) ? 'good' : 'bad'
  return (
    <span className={cx('inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 text-caption font-semibold whitespace-nowrap tabular-nums', TONE[tone], className)}>
      {dir === 'up' ? '▲ ' : dir === 'down' ? '▼ ' : ''}
      {text(delta, format)}
    </span>
  )
}
