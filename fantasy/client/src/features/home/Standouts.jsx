import { Link } from 'react-router-dom'
import { Avatar } from '../../components/ui'

// The big figure for a night: points for skaters, saves for goalies.
function headline(stats = {}) {
  if (stats.saves != null) return { value: stats.saves, unit: stats.saves === 1 ? 'save' : 'saves' }
  if (stats.points != null) return { value: stats.points, unit: stats.points === 1 ? 'point' : 'points' }
  return null
}

export default function Standouts({ players }) {
  const [lead, ...rest] = players
  if (!lead) return <p className="text-body text-ink-muted">Nobody has cleared the bar.</p>
  const figure = headline(lead.stats)
  return (
    <div className="grid gap-x-10 gap-y-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <article className="flex items-center gap-4 self-start border-l-4 border-volt-strong py-1 pl-4">
        <Avatar src={lead.headshot} name={lead.name} className="size-20 text-heading-2 sm:size-24" />
        <div className="min-w-0">
          <h3 className="text-heading-1 text-ink">
            <Link to={`/players/${lead.id}`} className="rounded-sm hover:underline">{lead.name}</Link>
          </h3>
          <p className="text-caption text-ink-muted">{lead.team} {lead.position}</p>
          {figure && (
            <p className="mt-1 text-body text-ink-muted">
              <span className="mr-1.5 font-display text-display-lg tabular-nums text-ink">{figure.value}</span>
              {figure.unit}
            </p>
          )}
          <p className="text-body text-ink">{lead.line}</p>
        </div>
      </article>
      <ul>
        {rest.map((p) => (
          <li key={p.id} className="border-b border-border first:border-t">
            <Link to={`/players/${p.id}`} className="flex items-center gap-3 rounded-sm py-2 hover:bg-surface-sunken">
              <Avatar src={p.headshot} name={p.name} className="size-9 text-caption" />
              <span className="min-w-0">
                <span className="block truncate text-body-strong text-ink">
                  {p.name} <span className="text-caption font-normal text-ink-muted">{p.team}</span>
                </span>
                <span className="block text-caption text-ink-muted">{p.line}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
