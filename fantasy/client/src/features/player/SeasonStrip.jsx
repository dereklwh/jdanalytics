import { useRef, useState } from 'react'
import { heatStyle } from '../../components/viz/heat'
import { SectionHeader } from '../../components/ui'
import { cx } from '../../components/ui/cx'
import { clock, formatMetric, shortDate } from '../../utils/format'
import { seasonAverage } from './games'

const opponent = (g) => `${g.home ? 'vs' : 'at'} ${g.opponent_abbrev}`

function reading(g, goalie) {
  const head = `${shortDate(g.game_date)} ${opponent(g)}`
  if (goalie) {
    return `${head}: ${g.goals_against ?? '-'} against on ${g.shots_faced ?? '-'} shots, ${formatMetric(g.gsax, 'signed1')} saved above expected${g.decision ? `, ${g.decision}` : ''}`
  }
  return `${head}: ${g.goals ?? '-'} G, ${g.assists ?? '-'} A, ${formatMetric(g.xg, 'dec2')} xG, ${clock(g.toi_seconds)} on ice`
}

// One cell per game, oldest first. Skaters show points against their own average, goalies
// goals saved above expected.
export default function SeasonStrip({ games, goalie }) {
  const [active, setActive] = useState(games.length - 1)
  const cells = useRef([])
  const average = seasonAverage(games, goalie ? 'gsax' : 'points')
  const at = Math.min(active, games.length - 1)

  const shade = (g) => {
    const value = goalie ? g.gsax : g.points
    if (value == null) return undefined
    const gap = value - (goalie ? 0 : average)
    return heatStyle(50 + Math.max(-1, Math.min(1, gap / (goalie ? 2 : 1.5))) * 50)
  }
  const onKeyDown = (e) => {
    const last = games.length - 1
    const to = { ArrowLeft: Math.max(0, at - 1), ArrowRight: Math.min(last, at + 1), Home: 0, End: last }[e.key]
    if (to == null) return
    e.preventDefault()
    setActive(to)
    cells.current[to]?.focus()
  }

  return (
    <section>
      <SectionHeader
        title="Every game"
        note={goalie
          ? 'Goals saved above expected. Blue is better than expected, orange worse.'
          : `Points. Blue is above the season's ${formatMetric(average, 'dec2')} a game, orange below.`}
      />
      <div role="group" aria-label="Games in the season" onKeyDown={onKeyDown} className="flex flex-wrap gap-0.5">
        {games.map((g, i) => (
          <button
            key={g.game_id}
            ref={(el) => { cells.current[i] = el }}
            type="button"
            tabIndex={i === at ? 0 : -1}
            aria-label={reading(g, goalie)}
            aria-pressed={i === at}
            onClick={() => setActive(i)}
            onFocus={() => setActive(i)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
            style={shade(g)}
            className={cx(
              'grid h-8 cursor-pointer place-items-center rounded-sm border text-caption font-semibold tabular-nums text-ink',
              goalie ? 'w-10' : 'w-7',
              i === at ? 'border-ink' : 'border-border',
            )}
          >
            {goalie ? formatMetric(g.gsax, 'signed1') : (g.points ?? '-')}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 text-label text-ink-muted">{games[at] && reading(games[at], goalie)}</p>
    </section>
  )
}
