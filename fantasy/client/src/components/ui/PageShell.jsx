import Navbar from './Navbar'
import { cx } from './cx'

export default function PageShell({ active, children, className }) {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <Navbar active={active} />
      <main className={cx('mx-auto w-full max-w-6xl flex-1 px-4 py-8', className)}>{children}</main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 text-caption text-ink-muted">
          <span>Data sourced from the NHL API</span>
          <span className="font-display text-ink">
            <span className="font-extrabold">jd</span>
            <span className="font-medium">analytics</span>
          </span>
        </div>
      </footer>
    </div>
  )
}
