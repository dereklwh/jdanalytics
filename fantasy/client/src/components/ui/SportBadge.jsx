const LABEL = { hockey: 'Hockey', badminton: 'Badminton' }
const DOT = { hockey: 'bg-sport-hockey', badminton: 'bg-sport-badminton' }

export default function SportBadge({ sport = 'hockey', children }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-2.5 text-caption font-medium text-ink">
      <span className={`h-2 w-2 rounded-full ${DOT[sport] ?? 'bg-ink-subtle'}`} aria-hidden="true" />
      {children ?? LABEL[sport] ?? sport}
    </span>
  )
}
