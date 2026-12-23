import { Link } from 'react-router-dom'
import { SectionHeader } from '../../components/ui'
import { shortDate } from '../../utils/format'
import TeamLogo from '../discover/TeamLogo'
import { gameTime } from '../discover/time'

export default function Schedule({ games }) {
  return (
    <section>
      <SectionHeader title="Next games" note="Your local time" />
      {games.length ? (
        <ul className="grid gap-x-10 md:grid-cols-2">
          {games.map((g) => (
            <li key={g.game_id} className="border-b border-border">
              <Link to={`/teams/${g.opponent}`} className="flex items-center gap-3 rounded-sm py-2 text-table hover:bg-surface-sunken">
                <span className="w-14 text-ink-muted tabular-nums">{shortDate(g.date)}</span>
                <span className="w-6 text-ink-muted">{g.home ? 'vs' : 'at'}</span>
                <TeamLogo abbr={g.opponent} />
                <span className="font-semibold text-ink">{g.opponent}</span>
                <span className="ml-auto text-ink-muted tabular-nums">{gameTime(g.start_time_utc)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body text-ink-muted">No games scheduled.</p>
      )}
    </section>
  )
}
