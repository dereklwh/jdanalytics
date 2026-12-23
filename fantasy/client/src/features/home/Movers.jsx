import { Link } from 'react-router-dom'
import { formatMetric } from '../../utils/format'
import { Avatar } from '../../components/ui'

function MoverList({ title, note, legend, players, empty, figure }) {
  return (
    <div className="min-w-0">
      <div className="border-t-2 border-ink pt-2 pb-1">
        <h2 className="text-heading-2 text-ink">{title}</h2>
        <p className="text-caption text-ink-muted">{note}</p>
        {legend}
      </div>
      {players.length ? (
        <ul>
          {players.map((p) => (
            <li key={p.id} className="border-b border-border">
              <Link to={`/players/${p.id}`} className="block rounded-sm py-2 hover:bg-surface-sunken">
                <span className="flex items-center gap-2">
                  <Avatar src={p.headshot} name={p.name} className="size-7 text-[11px]" />
                  <span className="truncate text-body-strong text-ink">{p.name}</span>
                  <span className="text-caption text-ink-muted">{p.team}</span>
                </span>
                {figure(p, players)}
                <span className="mt-1 block text-caption text-ink-muted">{p.line}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-3 text-body text-ink-muted">{empty}</p>
      )}
    </div>
  )
}

// Points in the last five against what the season rate would give over five games.
function FiveGames(color) {
  return function figure(p, players) {
    const usual = (s) => s.season_points_per_game * s.games
    const most = Math.max(...players.flatMap((x) => [x.stats.points, usual(x.stats)]), 1)
    const rows = [['Last 5', p.stats.points, color, 'int'], ['Usual', usual(p.stats), 'var(--data-4)', 'dec1']]
    return (
      <span className="mt-1.5 block">
        {rows.map(([label, value, fill, format]) => (
          <span key={label} className="grid grid-cols-[3rem_minmax(0,1fr)_2.25rem] items-center gap-2 text-caption">
            <span className="text-ink-muted">{label}</span>
            <span aria-hidden="true" className="h-2">
              <span className="block h-2 rounded-r-sm" style={{ width: `${(value / most) * 100}%`, backgroundColor: fill }} />
            </span>
            <span className="text-right font-semibold text-ink tabular-nums">{formatMetric(value, format)}</span>
          </span>
        ))}
      </span>
    )
  }
}

const DOT = 'size-3 rounded-full bg-ink'
const RING = 'size-3 rounded-full border-2 border-data-2 bg-surface'

function ChanceKey() {
  return (
    <p className="mt-1 flex items-center gap-4 text-caption text-ink-muted">
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className={DOT} />Scored</span>
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className={RING} />Expected</span>
    </p>
  )
}

// Goals (filled) trailing expected goals (hollow) on a shared scale.
function chanceGap(p, players) {
  const most = Math.max(...players.map((x) => x.stats.xg), 1)
  const at = (v) => `${(v / most) * 100}%`
  const { goals, xg } = p.stats
  return (
    <span
      role="img"
      aria-label={`${goals} goals, ${formatMetric(xg, 'dec1')} expected`}
      className="relative mx-1.5 mt-2 block h-3"
    >
      <span className="absolute inset-x-0 top-1.5 h-px bg-border" />
      <span className="absolute top-1 h-1" style={{ left: at(goals), width: at(Math.max(0, xg - goals)), backgroundColor: 'var(--data-2)' }} />
      <span className={`absolute top-0 -translate-x-1/2 ${DOT}`} style={{ left: at(goals) }} />
      <span className={`absolute top-0 -translate-x-1/2 ${RING}`} style={{ left: at(xg) }} />
    </span>
  )
}

export default function Movers({ hot, cold, due }) {
  return (
    <div className="grid gap-x-8 gap-y-8 md:grid-cols-3">
      <MoverList title="Hot" note="Well above their own pace" players={hot} figure={FiveGames('var(--data-1)')} empty="Too early to call anyone hot." />
      <MoverList title="Cold" note="Well below their own pace" players={cold} figure={FiveGames('var(--data-2)')} empty="Nobody has gone cold." />
      <MoverList
        title="Snakebitten"
        note="Chances without the goals, last 10 games"
        legend={<ChanceKey />}
        players={due}
        figure={chanceGap}
        empty="Nobody is snakebitten right now."
      />
    </div>
  )
}
