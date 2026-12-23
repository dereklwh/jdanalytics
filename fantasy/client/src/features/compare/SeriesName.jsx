import { cx } from '../../components/ui/cx'

// A player's name keyed to their series colour: the first is solid, the second dashed.
export default function SeriesName({ side, name }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-body-strong text-ink">
      <span aria-hidden="true" className={cx('w-5 shrink-0 border-t-[3px]', side === 'a' ? 'border-data-1' : 'border-dashed border-data-2')} />
      <span className="truncate">{name}</span>
    </span>
  )
}
