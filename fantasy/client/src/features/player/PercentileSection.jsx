import PercentileSlider from '../../components/viz/PercentileSlider'
import { SectionHeader } from '../../components/ui'
import { describeMetric, groupMeta, peerName } from './metricGroups'

export default function PercentileSection({ profile, catalogue }) {
  const { metrics, qualified, group_size: size, is_goalie: goalie } = profile
  const group = profile.player.position_group
  const byId = new Map(metrics.map((m) => [m.id, m]))
  const note = qualified
    ? `Percentile among ${size} qualified ${peerName(group)}. 100 is best.`
    : `Early: ranks need ${goalie ? '300 minutes' : '10 games and 100 minutes'}, so only values are shown.`

  return (
    <section>
      <SectionHeader title="Percentile ranks" note={note} />
      <div className="columns-1 gap-x-10 lg:columns-2">
        {groupMeta(catalogue).map(([heading, list]) => (
          <div key={heading} className="mb-4 break-inside-avoid">
            <h3 className="border-b border-border pb-1 text-body-strong text-ink">{heading}</h3>
            <div className="pt-1">
              {list.every((meta) => byId.get(meta.id)?.value == null) ? (
                <p className="py-1 text-label text-ink-muted">No {heading.toLowerCase()} data for this season.</p>
              ) : list.map((meta) => {
                const mine = byId.get(meta.id)
                return (
                  <PercentileSlider
                    key={meta.id}
                    label={meta.label}
                    value={mine?.value ?? null}
                    percentile={mine?.percentile ?? null}
                    format={meta.format}
                    neutral={meta.neutral}
                    description={describeMetric(meta, mine?.group_avg, group)}
                  />
                )
              })}
            </div>
          </div>
        ))}
      </div>
      {qualified && (
        <p className="text-caption text-ink-muted">
          Blue is above the middle of the group, orange below. Select a metric for its meaning.
        </p>
      )}
    </section>
  )
}
