import Scout from './Scout'
import { cx } from './cx'

export default function EmptyState({ state = 'default', title, children, action, role, titleClassName, className }) {
  return (
    <div role={role} className={cx('flex flex-col items-center gap-3 px-4 py-12 text-center', className)}>
      <Scout state={state} height={72} title="" />
      {title && <h2 className={cx('mt-2 text-heading-2', titleClassName ?? 'text-ink')}>{title}</h2>}
      {children && <p className="max-w-md text-body-lg text-ink-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
