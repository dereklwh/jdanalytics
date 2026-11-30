import { Link } from 'react-router-dom'
import { Logo, PageShell } from '../components/ui'

const ENTRIES = [
  { to: '/players', title: 'Players', blurb: 'Browse skaters & goalies' },
  { to: '/teams', title: 'Teams', blurb: 'League standings' },
]

export default function Home() {
  return (
    <PageShell>
      <section className="flex flex-col items-center gap-4 py-12 text-center sm:py-20">
        <Logo height={64} title="jdanalytics" />
        <p className="text-body-lg text-ink-muted">NHL stats, elegantly.</p>
      </section>

      <nav aria-label="Explore" className="mx-auto grid max-w-4xl grid-cols-1 gap-6 sm:grid-cols-2">
        {ENTRIES.map((e) => (
          <Link
            key={e.to}
            to={e.to}
            className="flex flex-col items-center gap-2 rounded-lg border border-border bg-surface px-6 py-12 text-center no-underline shadow-sm transition hover:-translate-y-0.5 hover:border-border-control hover:shadow-md"
          >
            <span className="text-heading-2 text-ink">{e.title}</span>
            <span className="text-body text-ink-muted">{e.blurb}</span>
          </Link>
        ))}
      </nav>
    </PageShell>
  )
}
