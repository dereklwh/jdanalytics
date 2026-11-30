import { cx } from './cx'

export default function Chip({ className, children }) {
  return (
    <span className={cx('inline-flex h-5 items-center gap-1 rounded-sm bg-surface-sunken px-1.5 text-caption font-semibold tracking-[0.02em] text-ink-muted', className)}>
      {children}
    </span>
  )
}
