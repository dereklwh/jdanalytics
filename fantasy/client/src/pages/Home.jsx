import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageShell, SearchInput } from '../components/ui'
import ScoutHero from '../components/ScoutHero'
import Today from '../features/home/Today'
import { findTeam } from '../utils/teamColors'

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
    return navigate(team ? `/teams/${team}` : `/players?q=${encodeURIComponent(q)}`)
  }

  return (
    <PageShell>
      <section className="flex flex-col gap-4 pb-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
        <div className="flex items-center gap-2">
          <ScoutHero />
          <div>
            <h1 className="text-heading-2 text-ink sm:text-heading-1">See the whole game</h1>
            <p className="text-body text-ink-muted">NHL stats, elegantly.</p>
          </div>
        </div>
        <form role="search" onSubmit={search} className="w-full lg:max-w-md">
          <SearchInput
            ref={inputRef}
            size="lg"
            label="Search players or teams"
            placeholder="Search players or teams..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            trailing={IS_MAC ? '⌘ K' : 'Ctrl K'}
            enterKeyHint="search"
          />
        </form>
      </section>
      <Today />
    </PageShell>
  )
}
