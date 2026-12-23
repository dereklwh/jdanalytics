import { useId, useState } from 'react'
import { cx } from '../../components/ui/cx'
import { nameMatches } from '../discover/leaders'

const LIMIT = 8

// Type-ahead over the leaderboard rows. Every typed word has to appear in the name.
export default function PlayerPicker({ label, players, selected, onPick, loading }) {
  const id = useId()
  const [query, setQuery] = useState(null) // null while closed
  const [active, setActive] = useState(0)
  const open = query != null
  const hits = open ? players.filter((p) => nameMatches(query, p.name)).slice(0, LIMIT) : []

  const choose = (player) => {
    setQuery(null)
    onPick(player.id)
  }
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return setQuery('')
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (hits.length ? (i + step + hits.length) % hits.length : 0))
    } else if (e.key === 'Enter' && hits[active]) {
      e.preventDefault()
      choose(hits[active])
    } else if (e.key === 'Escape') {
      setQuery(null)
    }
    return undefined
  }

  return (
    <div className="relative min-w-0">
      <label htmlFor={id} className="text-label text-ink-muted">{label}</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={hits[active] ? `${id}-${hits[active].id}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder={loading ? 'Loading players…' : 'Search players'}
        value={query ?? selected?.name ?? ''}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
        }}
        onFocus={(e) => e.target.select()}
        onClick={() => setQuery((q) => q ?? '')}
        onBlur={() => setQuery(null)}
        onKeyDown={onKeyDown}
        className="h-11 w-full rounded-md border border-border-control bg-surface px-3 text-body text-ink placeholder:text-ink-subtle"
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label={label} className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-auto rounded-md border border-border bg-surface p-1 shadow-md">
          {hits.map((p, i) => (
            <li
              key={p.id}
              id={`${id}-${p.id}`}
              role="option"
              aria-selected={i === active}
              // Keeps focus in the input so blur doesn't close the list before the click lands.
              onPointerDown={(e) => e.preventDefault()}
              onPointerMove={() => setActive(i)}
              onClick={() => choose(p)}
              className={cx('flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-sm px-2 text-body text-ink', i === active && 'bg-volt-soft')}
            >
              <span className="truncate">{p.name}</span>
              <span className="shrink-0 text-caption text-ink-muted">{p.position} {p.team}</span>
            </li>
          ))}
          {!hits.length && (
            <li className="px-2 py-2 text-label text-ink-muted">
              {loading ? 'Loading players…' : 'No one by that name. Check the spelling.'}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
