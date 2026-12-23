import { Link } from 'react-router-dom'
import { Button, SectionHeader } from '../../components/ui'
import { useApi } from '../../hooks/useApi'
import { longDate } from '../discover/time'
import GameList from './GameList'
import { isFinal } from './gameState'
import Movers from './Movers'
import Standouts from './Standouts'

const DAY_MS = 86400000

// Home already has Scout up top, so its loading and error states are plain text.
export default function Today() {
  const { data, error, status, loading, retry } = useApi('/today')
  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 border-t-2 border-ink py-6">
        <p className="text-body text-ink">
          {status === 503 ? "Today's numbers are not ready yet." : 'Lost sight of the data for a second.'}
        </p>
        <Button variant="secondary" size="sm" onClick={retry}>Try again</Button>
      </div>
    )
  }
  if (loading && !data) {
    return <p role="status" className="min-h-[50vh] border-t-2 border-ink py-6 text-body text-ink-muted">Scanning the ice…</p>
  }

  const { date, live, games, last_game_date: last, standouts, hot, cold, due } = data
  const lastNight = last && new Date(date) - new Date(last) === DAY_MS

  // Stats can land while some of the same night's games are still being played.
  const sameDay = last === date
  const allDone = games.every(isFinal)
  const recapTitle = sameDay ? (allDone ? "Tonight's standouts" : 'Standouts so far')
    : lastNight ? 'Last night' : 'Last game day'

  const tonight = games.length > 0 && (
    <section key="tonight">
      <SectionHeader
        title="Tonight"
        note={`${games.length} ${games.length === 1 ? 'game' : 'games'}, times in your zone. Form, not a forecast`}
      />
      {!live && <p className="pb-2 text-caption text-warning">The NHL schedule is unreachable, so this is the stored one.</p>}
      <GameList games={games} />
    </section>
  )
  const recap = last && (
    <section key="recap">
      <SectionHeader title={recapTitle} note={longDate(last)} />
      <Standouts players={standouts} />
    </section>
  )

  return (
    <div className="flex flex-col gap-10">
      {!games.length && (
        <p className="border-t-2 border-ink pt-3 text-body-lg text-ink">
          {last ? 'No games tonight. Here is where things stand.' : "The season hasn't started. I'll be watching from the first faceoff."}
          {!live && <span className="block text-caption text-warning">The NHL schedule is unreachable right now.</span>}
        </p>
      )}
      {tonight}
      {recap}
      {last && <Movers hot={hot} cold={cold} due={due} />}
      <p className="text-caption text-ink-muted">
        xG is our own estimate of how often a shot like that scores.{' '}
        <Link to="/about/xg" className="text-link hover:underline">How it works</Link>
      </p>
    </div>
  )
}
