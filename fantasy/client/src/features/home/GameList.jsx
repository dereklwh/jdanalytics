import { useEffect, useRef } from 'react'
import { Button } from '../../components/ui'
import { useUrlState } from '../../hooks/useUrlState'
import { isFinal, isLive } from './gameState'
import Matchup from './Matchup'

// Busy nights fold, so the rest of the page isn't pushed far down.
const FOLD_OVER = 5
const SHOWN = 4

const rank = (game) => (isLive(game) ? 0 : isFinal(game) ? 2 : 1)
const inOrder = (games) => [...games].sort(
  (a, b) => rank(a) - rank(b) || String(a.start_time_utc).localeCompare(String(b.start_time_utc)))

export default function GameList({ games }) {
  const { params, patch } = useUrlState()
  const folds = games.length > FOLD_OVER
  const all = params.get('games') === 'all'
  const ordered = folds ? inOrder(games) : games
  const shown = folds && !all ? ordered.slice(0, SHOWN) : ordered
  const list = useRef(null)
  const pressed = useRef(null)

  // Opening moves on to the first game revealed; folding keeps the button in view.
  useEffect(() => {
    const button = pressed.current
    if (!button) return
    pressed.current = null
    if (all) list.current.children[SHOWN]?.querySelector('a')?.focus()
    else button.scrollIntoView({ block: 'nearest' })
  }, [all])

  const toggle = (e) => {
    pressed.current = e.currentTarget
    patch({ games: all ? '' : 'all' })
  }

  return (
    <>
      <ul ref={list} id="tonight-games" className="-mt-3">
        {shown.map((g) => <Matchup key={g.game_id} game={g} />)}
      </ul>
      {folds && (
        <Button variant="secondary" className="mt-3 w-full sm:w-auto" aria-expanded={all} aria-controls="tonight-games" onClick={toggle}>
          {all ? 'Show fewer games' : `Show all ${games.length} games`}
        </Button>
      )}
    </>
  )
}
