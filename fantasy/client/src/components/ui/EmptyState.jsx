import Logo from './Logo'

export default function EmptyState({ title, children, action, className = '' }) {
  return (
    <div className={`flex flex-col items-center gap-3 px-4 py-12 text-center ${className}`}>
      <Logo variant="bird" height={48} title="" />
      <h2 className="text-heading-2 text-ink">{title}</h2>
      {children && <p className="max-w-md text-body text-ink-muted">{children}</p>}
      {action}
    </div>
  )
}
