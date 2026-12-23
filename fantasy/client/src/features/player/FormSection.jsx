import { useMemo } from 'react'
import RollingLine from '../../components/viz/RollingLine'
import { SectionHeader, SegmentedControl } from '../../components/ui'
import { useUrlState } from '../../hooks/useUrlState'
import { WINDOWS, rolling } from './games'

export function WindowSwitch({ size, set }) {
  return (
    <SegmentedControl
      label="Games in each average"
      accent={false}
      options={[{ value: '5', label: '5' }, { value: '10', label: '10' }, { value: '20', label: '20' }]}
      value={size}
      onChange={(v) => set('window', v === WINDOWS[0] ? null : v)}
    />
  )
}

export default function FormSection({ games, goalie }) {
  const { pick, set } = useUrlState()
  const size = pick('window', WINDOWS)
  const series = useMemo(() => {
    const [actual, expected] = goalie ? ['goals_against', 'xga'] : ['goals', 'xg']
    return [
      { id: actual, label: goalie ? 'Goals against' : 'Goals', color: 'var(--data-1)', points: rolling(games, actual, Number(size)) },
      { id: expected, label: goalie ? 'Expected against' : 'Expected goals', color: 'var(--data-4)', dashed: true, points: rolling(games, expected, Number(size)) },
    ]
  }, [games, goalie, size])

  return (
    <section>
      <SectionHeader title="Rolling form" note={`Per game, over the last ${size} games`} action={<WindowSwitch size={size} set={set} />} />
      {games.length <= Number(size) ? (
        // One full window is a single point, not a line.
        <p className="text-body text-ink-muted">
          {games.length} {games.length === 1 ? 'game' : 'games'} played. A {size}-game rolling line needs {Number(size) + 1}.
          {games.length > 5 && ' Try a shorter window.'}
        </p>
      ) : (
        <RollingLine series={series} format="dec2" />
      )}
    </section>
  )
}
