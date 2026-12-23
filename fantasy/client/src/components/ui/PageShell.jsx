import Navbar from './Navbar'
import { cx } from './cx'

// `bleed` lets a page run full-width bands; it then sets its own side padding.
export default function PageShell({ active, children, className, bleed = false }) {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <Navbar active={active} />
      <main className={cx('w-full flex-1 py-8', !bleed && 'mx-auto max-w-6xl px-4', className)}>{children}</main>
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
