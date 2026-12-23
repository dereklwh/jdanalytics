import { useState } from 'react'
import { SectionHeader } from '../../components/ui'
import { formatMetric, ordinal } from '../../utils/format'

const TEAMS = 32

export default function Ranks({ metrics, meta }) {
  const ranked = metrics
    .map((m) => ({ ...m, ...meta.find((x) => x.id === m.id) }))
    .filter((m) => m.label && m.rank != null)
  const strengths = ranked.filter((m) => m.rank <= TEAMS / 2).sort((a, b) => a.rank - b.rank)
  const weaknesses = ranked.filter((m) => m.rank > TEAMS / 2).sort((a, b) => b.rank - a.rank)

  return (
    <section>
      <SectionHeader title="Strengths and weaknesses" note="League rank out of 32. 1st is best" />
      {ranked.length ? (
        <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
          <List title="Strengths" rows={strengths} color="var(--data-1)" empty="Nothing in the top half yet." />
          <List title="Weaknesses" rows={weaknesses} color="var(--data-2)" empty="Nothing in the bottom half." />
        </div>
      ) : (
        <p className="text-body text-ink-muted">No rankings yet. They appear once games are played.</p>
      )}
    </section>
  )
}

function List({ title, rows, color, empty }) {
  return (
    <div className="min-w-0">
      <h3 className="border-b border-border-control pb-1 text-label font-semibold text-ink">{title}</h3>
      {rows.length ? (
        <ul>{rows.map((m) => <Row key={m.id} m={m} color={color} />)}</ul>
      ) : (
        <p className="py-2 text-caption text-ink-muted">{empty}</p>
      )}
    </div>
  )
}

function Row({ m, color }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="border-b border-border py-1.5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_3rem] items-baseline gap-x-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="min-h-8 cursor-pointer justify-self-start rounded-sm text-left text-label text-ink underline decoration-ink-subtle decoration-dotted underline-offset-4"
        >
          {m.label}
        </button>
        <span className="text-right text-table tabular-nums">
          <span className="font-semibold text-ink">{formatMetric(m.value, m.format)}</span>
          <span className="ml-2 text-caption text-ink-muted">avg {formatMetric(m.league_avg, m.format)}</span>
        </span>
        <span className="text-right font-display font-bold tabular-nums text-ink">{ordinal(m.rank)}</span>
      </div>
      <div aria-hidden="true" className="mt-1 h-1 rounded-full bg-surface-sunken">
        <div className="h-1 rounded-full" style={{ width: `${((TEAMS + 1 - m.rank) / TEAMS) * 100}%`, backgroundColor: color }} />
      </div>
      {open && <p className="pt-1.5 text-caption text-ink-muted">{m.description}</p>}
    </li>
  )
}
