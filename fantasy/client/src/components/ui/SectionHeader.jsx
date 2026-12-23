import { cx } from './cx'

// Heading of a full-width section: a heavy rule, the title, then a note or control on the right.
export default function SectionHeader({ title, note, action, className }) {
  return (
    <header className={cx('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t-2 border-ink pt-2 pb-3', className)}>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
        <h2 className="text-heading-2 text-ink">{title}</h2>
        {note && <p className="text-caption text-ink-muted">{note}</p>}
      </div>
      {action}
    </header>
  )
}
