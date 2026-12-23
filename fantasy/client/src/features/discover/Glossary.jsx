import { shortLabel } from './leaders'

export default function Glossary({ metrics, title = 'What these columns mean' }) {
  return (
    <details className="mt-4 border-y border-border">
      <summary className="cursor-pointer py-2.5 text-label font-semibold text-ink">{title}</summary>
      <dl className="grid gap-x-8 gap-y-2 pb-4 sm:grid-cols-2">
        {metrics.map((m) => (
          <div key={m.id}>
            <dt className="text-label text-ink">
              <span className="font-semibold">{shortLabel(m)}</span>
              {shortLabel(m) !== m.label && <span className="text-ink-muted"> {m.label}</span>}
            </dt>
            <dd className="text-caption text-ink-muted">{m.description}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
