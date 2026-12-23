import { Link, useLocation } from 'react-router-dom'
import Logo from './Logo'
import ThemeToggle from './ThemeToggle'
import { cx } from './cx'

const DEFAULT_LINKS = [
  { label: 'Players', href: '/players' },
  { label: 'Teams', href: '/teams' },
  { label: 'Compare', href: '/compare' },
]

export default function Navbar({ links = DEFAULT_LINKS, active, homeHref = '/', right }) {
  const { pathname } = useLocation()
  const wanted = active?.toLowerCase()
  const isActive = (l) =>
    wanted != null
      ? wanted === l.label.toLowerCase() || wanted === l.href?.toLowerCase().replace(/^\//, '') || wanted === l.href?.toLowerCase()
      : pathname === l.href || pathname.startsWith(`${l.href}/`)
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-stretch gap-2 px-3 sm:gap-6 sm:px-4">
        <Link to={homeHref} aria-label="jdanalytics home" className="inline-flex items-center rounded-sm">
          <Logo height={34} title="jdanalytics" className="max-sm:h-6 max-sm:w-auto" />
        </Link>
        <div className="flex items-stretch sm:gap-1">
          {links.map((l) => {
            const on = isActive(l)
            return (
              <Link
                key={l.label}
                to={l.href ?? '/'}
                aria-current={on ? 'page' : undefined}
                className={cx(
                  'relative flex items-center px-2 text-[14px] leading-5 font-medium rounded-md hover:bg-surface-sunken hover:text-ink sm:px-3',
                  on ? 'text-ink' : 'text-ink-muted',
                )}
              >
                {l.label}
                {on && <span className="absolute inset-x-2 -bottom-px h-[3px] rounded-full bg-volt-strong" aria-hidden="true" />}
              </Link>
            )
          })}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {right}
          <ThemeToggle />
        </div>
      </nav>
    </header>
  )
}
