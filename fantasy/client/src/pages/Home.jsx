import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FiArrowUpRight, FiBarChart2, FiUsers } from 'react-icons/fi'
import { PageShell, SearchInput } from '../components/ui'
import ScoutHero from '../components/ScoutHero'
import { findTeam } from '../utils/teamColors'

const ENTRIES = [
  { to: '/players', title: 'Players', blurb: 'Explore skaters, goalies and individual performance.', icon: <FiUsers size={26} /> },
  { to: '/teams', title: 'Teams', blurb: 'Standings, team statistics and league performance.', icon: <FiBarChart2 size={26} /> },
]

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export default function Home() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const search = (e) => {
    e.preventDefault()
    const q = query.trim()
    if (!q) return navigate('/players')
    const team = findTeam(q)
    navigate(team ? `/players?team=${team}` : `/players?q=${encodeURIComponent(q)}`)
  }

  return (
    <PageShell>
      <section className="flex flex-col items-center gap-3 pt-12 pb-10 text-center sm:pt-20">
        <ScoutHero height={72} />
        <h1 className="mt-6 text-heading-1 text-ink">See the whole game</h1>
        <p className="text-body-lg text-ink-muted">NHL stats, elegantly.</p>
        <form role="search" onSubmit={search} className="mt-6 w-full max-w-3xl">
          <SearchInput
            ref={inputRef}
            size="lg"
            placeholder="Search players or teams..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            trailing={IS_MAC ? '⌘ K' : 'Ctrl K'}
            enterKeyHint="search"
          />
        </form>
      </section>

      <nav aria-label="Explore" className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {ENTRIES.map(({ to, title, blurb, icon }) => (
          <Link
            key={to}
            to={to}
            className="group relative flex min-h-56 flex-col gap-3 rounded-lg border border-border bg-surface p-7 no-underline shadow-sm transition hover:-translate-y-0.5 hover:border-border-control hover:shadow-md"
          >
            <span className="text-volt-strong" aria-hidden="true">{icon}</span>
            <span className="mt-2 text-heading-2 text-ink">{title}</span>
            <span className="max-w-sm text-body-lg text-ink-muted">{blurb}</span>
            <FiArrowUpRight
              size={18}
              className="absolute right-7 bottom-7 text-ink-subtle transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
              aria-hidden="true"
            />
          </Link>
        ))}
      </nav>

      <p className="mt-12 text-center text-caption text-ink-muted">Built for the love of the game. And the data.</p>
    </PageShell>
  )
}
