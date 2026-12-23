import { useMemo } from 'react'
import RollingLine from '../../components/viz/RollingLine'
import { SectionHeader, SegmentedControl } from '../../components/ui'
import { useUrlState } from '../../hooks/useUrlState'
import { WindowSwitch } from '../player/FormSection'
import { WINDOWS, rolling } from '../player/games'

const SKATER = [{ value: 'points', label: 'Points' }, { value: 'goals', label: 'Goals' }, { value: 'xg', label: 'xG' }]
const GOALIE = [{ value: 'gsax', label: 'GSAx' }, { value: 'goals_against', label: 'GA' }]

export default function CompareForm({ a, b, goalie }) {
  const { pick, set } = useUrlState()
  const options = goalie ? GOALIE : SKATER
  const metric = pick('form', options.map((o) => o.value))
  const size = pick('window', WINDOWS)
  const series = useMemo(
    () => [
      { id: 'a', label: a.player.name, color: 'var(--data-1)', points: rolling(a.games, metric, Number(size)) },
      { id: 'b', label: b.player.name, color: 'var(--data-2)', dashed: true, points: rolling(b.games, metric, Number(size)) },
    ],
    [a, b, metric, size],
  )
  const chosen = options.find((o) => o.value === metric).label
  const short = [a, b].filter((p) => p.games.length <= Number(size))

  return (
    <section>
      <SectionHeader
        title="Rolling form"
        note={`${chosen} per game, over the last ${size} games`}
        action={(
          <div className="flex flex-wrap gap-2">
            <SegmentedControl label="Figure" accent={false} options={options} value={metric} onChange={(v) => set('form', v === options[0].value ? null : v)} />
            <WindowSwitch size={size} set={set} />
          </div>
        )}
      />
      {short.map((p) => (
        <p key={p.player.id} className="mb-2 text-label text-ink-muted">
          {p.player.name} has {p.games.length} {p.games.length === 1 ? 'game' : 'games'}, too few for a {size}-game rolling line.
        </p>
      ))}
      {series.some((s) => s.points.length > 1) && <RollingLine series={series} format="dec2" />}
    </section>
  )
}
