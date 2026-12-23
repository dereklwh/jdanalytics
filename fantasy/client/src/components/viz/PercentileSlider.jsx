import { useId, useState } from 'react'
import { formatMetric, ordinal } from '../../utils/format'
import { cx } from '../ui/cx'

const toneOf = (percentile) => (percentile > 50 ? 'var(--data-1)' : percentile < 50 ? 'var(--data-2)' : 'var(--data-4)')

// One metric ranked against the position group. With `compare` = {value, percentile, name,
// selfName} it mirrors two players around the label, coloured by player instead of by rank.
export default function PercentileSlider({ label, value, percentile, format, description, compare, neutral }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const name = (
    <span className="min-w-0 text-label text-ink">
      {description ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className={cx('min-h-8 cursor-pointer rounded-sm underline decoration-ink-subtle decoration-dotted underline-offset-4 hover:decoration-solid', compare ? 'text-center' : 'text-left')}
        >
          {label}
        </button>
      ) : (
        label
      )}
    </span>
  )
  const note = open && (
    <p id={id} className="col-span-full pb-2 text-caption text-ink-muted">{description}</p>
  )

  if (compare) {
    return (
      <div className="grid grid-cols-[4.25rem_1fr_1fr_4.25rem] items-center gap-x-2 py-0.5 sm:grid-cols-[4.5rem_1fr_11rem_1fr_4.5rem] sm:gap-x-3">
        <div className="col-span-full text-center sm:order-3 sm:col-span-1">{name}</div>
        <span className="text-table font-semibold whitespace-nowrap text-ink sm:order-1">{formatMetric(value, format)}</span>
        <Track mirrored label={label} who={compare.selfName} value={value} percentile={percentile} color="var(--data-1)" className="sm:order-2" />
        <Track label={label} who={compare.name} value={compare.value} percentile={compare.percentile} color="var(--data-2)" className="sm:order-4" />
        <span className="text-right text-table font-semibold whitespace-nowrap text-ink sm:order-5">{formatMetric(compare.value, format)}</span>
        <div className="col-span-full text-center sm:order-6">{note}</div>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_4.25rem] items-center gap-x-3 py-0.5 sm:grid-cols-[11rem_minmax(0,1fr)_4.5rem]">
      {name}
      <Track label={label} value={value} percentile={percentile} color={percentile == null ? undefined : neutral ? 'var(--data-4)' : toneOf(percentile)} />
      <span className="text-right text-table font-semibold text-ink">{formatMetric(value, format)}</span>
      {note}
    </div>
  )
}

// The bubble sits at the percentile, inset so 0 and 100 stay inside the track.
function Track({ label, percentile, value, color, mirrored, who, className }) {
  if (percentile == null) {
    return (
      <span className={cx('flex h-7 items-center text-caption text-ink-muted', mirrored ? 'justify-end' : who ? 'justify-start' : 'justify-center', className)}>
        {value == null ? '' : 'early'}
      </span>
    )
  }
  const p = Math.max(0, Math.min(100, percentile))
  const edge = mirrored ? 'right' : 'left'
  const center = `calc(${p}% + ${14 - p * 0.28}px)`
  return (
    <span
      role="img"
      aria-label={`${who ? `${who}, ` : ''}${label}: ${ordinal(percentile)} percentile`}
      className={cx('relative block h-7', className)}
    >
      <span className="absolute inset-x-0 top-3 h-1 rounded-full bg-surface-sunken" />
      <span
        className="absolute top-3 h-1 rounded-full"
        style={{ [edge]: 0, width: center, backgroundColor: color }}
      />
      <span className="absolute top-2 h-3 w-px bg-border-control" style={{ [edge]: '50%' }} />
      <span
        className="absolute top-0 grid size-7 place-items-center rounded-full border-[3px] bg-surface text-[11px] font-bold tabular-nums text-ink transition-[left,right] duration-300 motion-reduce:transition-none"
        style={{ [edge]: `calc(${center} - 14px)`, borderColor: color }}
      >
        {percentile}
      </span>
    </span>
  )
}
