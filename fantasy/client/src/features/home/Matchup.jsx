import { Link } from 'react-router-dom'
import { cx } from '../../components/ui/cx'
import { formatMetric } from '../../utils/format'
import FormStrip from '../discover/FormStrip'
import TeamLogo from '../discover/TeamLogo'
import { gameTime } from '../discover/time'
import { isFinal, isLive } from './gameState'

function status(game) {
  if (isLive(game)) return 'Live'
  if (isFinal(game)) return 'Final'
  return gameTime(game.start_time_utc)
}

// One game: the two sides at the edges and their chance share mirrored between them.
export default function Matchup({ game }) {
  const { away, home } = game
  const started = isLive(game) || isFinal(game)
  return (
    <li className="grid grid-cols-2 items-center gap-x-4 gap-y-2 border-b border-border py-4 sm:grid-cols-[11rem_minmax(0,1fr)_11rem] sm:gap-x-6">
      <Side side={away} started={started} venue="Away" />
      <Side side={home} started={started} venue="Home" flip className="sm:order-3" />
      <div className="col-span-2 min-w-0 sm:col-span-1">
        <p className={cx('mb-1 text-center text-label font-semibold tabular-nums', isLive(game) ? 'text-negative' : 'text-ink')}>
          {status(game)}
        </p>
        <p className="text-center text-caption text-ink-muted">Expected goal share</p>
        <Compare label="Last 10" away={away} home={home} field="last10_xgf_pct" />
        <Compare label="Season" away={away} home={home} field="xgf_pct" quiet />
      </div>
    </li>
  )
}

function Side({ side, started, venue, flip, className }) {
  const { record } = side
  return (
    <div className={cx('flex min-w-0 flex-col gap-1', flip ? 'items-end text-right' : 'items-start', className)}>
      <div className={cx('flex items-center gap-2', flip && 'flex-row-reverse')}>
        <TeamLogo abbr={side.abbrev} className="size-9" />
        <Link
          to={`/teams/${side.abbrev}`}
          title={side.name}
          aria-label={`${venue}: ${side.name ?? side.abbrev}`}
          className="rounded-sm font-display text-heading-2 text-ink hover:underline"
        >
          {side.abbrev}
        </Link>
        {started && side.score != null && <span className="font-display text-stat-xl tabular-nums text-ink">{side.score}</span>}
      </div>
      <p className="text-caption text-ink-muted tabular-nums">
        {venue}, {record?.wins == null ? '-' : `${record.wins}-${record.losses}-${record.ot_losses}`}
      </p>
      <FormStrip results={side.last5} />
    </div>
  )
}

function Compare({ label, away, home, field, quiet }) {
  return (
    <div className="grid grid-cols-[3.25rem_minmax(0,1fr)_3.5rem_minmax(0,1fr)_3.25rem] items-center gap-x-1.5 py-0.5">
      <Value value={away[field]} team={away.abbrev} label={label} quiet={quiet} />
      <Bar value={away[field]} mirrored quiet={quiet} />
      <span className={cx('text-center text-caption', quiet ? 'text-ink-muted' : 'text-ink')}>{label}</span>
      <Bar value={home[field]} quiet={quiet} />
      <Value value={home[field]} team={home.abbrev} label={label} quiet={quiet} right />
    </div>
  )
}

function Value({ value, team, label, quiet, right }) {
  return (
    <span className={cx('text-table tabular-nums', right && 'text-right', quiet ? 'text-ink-muted' : 'font-semibold text-ink')}>
      <span className="sr-only">{team} expected goal share, {label}: </span>
      {formatMetric(value, 'pct1')}
    </span>
  )
}

// Length is the share from zero; the tick marks an even split.
function Bar({ value, mirrored, quiet }) {
  const edge = mirrored ? 'right' : 'left'
  return (
    <span aria-hidden="true" className={cx('relative block', quiet ? 'h-1.5' : 'h-3')}>
      <span className="absolute inset-0 rounded-sm bg-surface-sunken" />
      {value != null && (
        <span
          className={cx('absolute inset-y-0', mirrored ? 'rounded-l-sm' : 'rounded-r-sm')}
          style={{ [edge]: 0, width: `${value * 100}%`, backgroundColor: value >= 0.5 ? 'var(--data-1)' : 'var(--data-2)', opacity: quiet ? 0.6 : 1 }}
        />
      )}
      <span className="absolute -inset-y-0.5 left-1/2 w-px bg-ink" />
    </span>
  )
}
