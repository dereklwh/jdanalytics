import { memo, useState } from 'react'
import { Link } from 'react-router-dom'
import Chip from './Chip'
import SportBadge from './SportBadge'

function initials(name) {
  return (name || '').split(/\s+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase()
}

// note: optional small element beside the team chip, e.g. a change indicator for the active sort.
function PlayerCard({ name, position, team, sport, headshot, teamLogo, stats = [], note, href = '#' }) {
  const [failed, setFailed] = useState(false)
  return (
    <Link
      to={href}
      className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface text-inherit no-underline transition-[box-shadow,border-color] hover:border-volt-strong hover:shadow-md focus-visible:border-volt-strong"
    >
      <div className="flex flex-1 items-center gap-3 p-4">
        {headshot && !failed ? (
          <img
            src={headshot}
            alt=""
            loading="lazy"
            onError={() => setFailed(true)}
            className="h-12 w-12 shrink-0 rounded-full bg-surface-sunken object-cover"
          />
        ) : (
          <div
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary font-display text-[18px] leading-none font-bold tracking-[0.02em] text-on-primary"
            aria-hidden="true"
          >
            {initials(name)}
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="truncate text-body-strong text-ink">{name}</div>
          <div className="flex flex-wrap items-center gap-2">
            {position && <span className="font-display text-caption font-bold tracking-[0.06em] text-ink-muted">{position}</span>}
            {team && (
              <Chip>
                {teamLogo && <img src={teamLogo} alt="" className="h-3.5 w-3.5" />}
                {team}
              </Chip>
            )}
            {sport && <SportBadge sport={sport} />}
            {note}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-4 border-t border-border bg-surface-sunken">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col items-center gap-0.5 py-2">
            <span className="font-display text-[10px] leading-[14px] font-bold tracking-[0.08em] text-ink-muted">{s.label}</span>
            <span className="font-display text-[18px] leading-6 font-bold tabular-nums text-ink">{s.value}</span>
          </div>
        ))}
      </div>
    </Link>
  )
}

export default memo(PlayerCard)
