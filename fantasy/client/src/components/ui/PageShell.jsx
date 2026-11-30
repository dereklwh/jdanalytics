import Navbar from './Navbar'
import Logo from './Logo'
import { cx } from './cx'

export default function PageShell({ active, children, className }) {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <Navbar active={active} />
      <main className={cx('mx-auto w-full max-w-6xl flex-1 px-4 py-8', className)}>{children}</main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-4 text-caption text-ink-muted">
          <Logo variant="bird" height={16} title="" />
          <span>Data: NHL API</span>
        </div>
      </footer>
    </div>
  )
}
