import PercentileSlider from '../../components/viz/PercentileSlider'
import { SectionHeader } from '../../components/ui'
import { groupMeta } from '../player/metricGroups'
import SeriesName from './SeriesName'

export default function CompareSliders({ a, b, catalogue }) {
  const find = (profile, id) => profile.metrics.find((m) => m.id === id)
  const mixedGroups = a.player.position_group !== b.player.position_group
  const early = !a.qualified || !b.qualified
  const note = [
    mixedGroups ? 'Each is ranked against their own position group.' : 'Percentile within the position group. 100 is best.',
    early && '"early" means too little ice time to rank.',
  ].filter(Boolean).join(' ')

  return (
    <section>
      <SectionHeader title="Percentile ranks" note={note} />
      <div className="mb-3 flex justify-between gap-4">
        <SeriesName side="a" name={a.player.name} />
        <SeriesName side="b" name={b.player.name} />
      </div>
      {groupMeta(catalogue).map(([heading, list]) => (
        <div key={heading} className="mb-4">
          <h3 className="border-b border-border pb-1 text-center text-body-strong text-ink">{heading}</h3>
          <div className="pt-1">
            {list.every((meta) => find(a, meta.id)?.value == null && find(b, meta.id)?.value == null) ? (
              <p className="py-1 text-center text-label text-ink-muted">No {heading.toLowerCase()} data for this season.</p>
            ) : list.map((meta) => {
              const mine = find(a, meta.id)
              const theirs = find(b, meta.id)
              return (
                <PercentileSlider
                  key={meta.id}
                  label={meta.label}
                  value={mine?.value ?? null}
                  percentile={mine?.percentile ?? null}
                  format={meta.format}
                  description={meta.neutral ? `${meta.description} Neither good nor bad: 100 means the most.` : meta.description}
                  compare={{
                    value: theirs?.value ?? null,
                    percentile: theirs?.percentile ?? null,
                    name: b.player.name,
                    selfName: a.player.name,
                  }}
                />
              )
            })}
          </div>
        </div>
      ))}
    </section>
  )
}
