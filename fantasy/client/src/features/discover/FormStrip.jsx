import { cx } from '../../components/ui/cx'

const RESULT = {
  W: { word: 'win', style: 'border-ink bg-ink text-bg' },
  OTL: { word: 'overtime loss', style: 'border-border-control bg-surface-sunken text-ink' },
  L: { word: 'loss', style: 'border-border-control bg-surface text-ink-muted' },
}

// Recent results, oldest first. Filled, shaded and hollow differ without colour.
export default function FormStrip({ results = [], className }) {
  if (!results.length) return <span className="text-caption text-ink-muted">No games yet</span>
  const words = results.map((r) => RESULT[r]?.word ?? r).join(', ')
  return (
    <span role="img" aria-label={`Last ${results.length}, oldest first: ${words}`} className={cx('inline-flex gap-0.5', className)}>
      {results.map((r, i) => (
        <span key={i} className={cx('grid size-4 place-items-center rounded-sm border text-[10px] leading-none font-bold', RESULT[r]?.style)}>
          {r === 'OTL' ? 'O' : r}
        </span>
      ))}
    </span>
  )
}
