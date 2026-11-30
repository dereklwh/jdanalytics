import { cx } from './cx'

export default function Card({ as = 'section', title, subtitle, action, padded = true, className, children }) {
  const Tag = as
  return (
    <Tag className={cx('rounded-lg border border-border bg-surface shadow-sm', padded && 'p-5', className)}>
      {(title || action) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-heading-2 text-ink">{title}</h2>}
            {subtitle && <p className="text-label text-ink-muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </Tag>
  )
}
