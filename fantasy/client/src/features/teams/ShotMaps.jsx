import { useMemo } from 'react'
import { Button, SectionHeader, SegmentedControl, Select } from '../../components/ui'
import Rink from '../../components/viz/Rink'
import { heatGrid } from '../../components/viz/rinkGeometry'
import { useApi } from '../../hooks/useApi'
import { useUrlState } from '../../hooks/useUrlState'

const MAPS = [
  { value: 'heat', label: 'Heat' },
  { value: 'zones', label: 'Zones' },
  { value: 'goals', label: 'Goals' },
  { value: 'shots', label: 'All shots' },
]
const STRENGTHS = [
  { value: '', label: 'All strengths' },
  { value: 'ev', label: 'Even strength' },
  { value: 'pp', label: 'Shooter on power play' },
  { value: 'sh', label: 'Shooter short-handed' },
]

export default function ShotMaps({ abbr, games, suffix }) {
  const { params, patch: setParams } = useUrlState()
  const map = MAPS.some((m) => m.value === params.get('map')) ? params.get('map') : 'heat'
  const strength = STRENGTHS.some((s) => s.value === params.get('strength')) ? params.get('strength') ?? '' : ''
  const { data, error, retry } = useApi(`/teams/${abbr}/shots${suffix}`)

  const [made, allowed] = useMemo(() => {
    const keep = (shots = []) => shots.filter((s) =>
      (!strength || s.strength === strength) && (map !== 'goals' || s.result === 'goal'))
    return [keep(data?.for), keep(data?.against)]
  }, [data, strength, map])

  // Both maps come from the same games, so one shared ceiling makes them comparable.
  const heatMax = useMemo(
    () => (map === 'heat' ? Math.max(heatGrid(made).reach, heatGrid(allowed).reach) : undefined),
    [map, made, allowed],
  )

  return (
    <section>
      <SectionHeader title="Shot maps" note="Net at the top" />
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <SegmentedControl
          label="Map style"
          accent={false}
          options={MAPS}
          value={map}
          onChange={(v) => setParams({ map: v === 'heat' ? '' : v })}
        />
        <Select label="Strength" className="w-52" value={strength} options={STRENGTHS} onChange={(e) => setParams({ strength: e.target.value })} />
      </div>
      {error ? (
        <p role="alert" className="flex items-center gap-3 text-body text-ink-muted">
          Shot maps did not load. <Button variant="secondary" size="sm" onClick={retry}>Try again</Button>
        </p>
      ) : !data ? (
        <p role="status" className="py-10 text-body text-ink-muted">Loading shot maps…</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {[[`${abbr} attempts`, made], ['Opponent attempts', allowed]].map(([title, shots]) => (
            <div key={title} data-theme="dark" className="min-w-0 rounded-lg bg-bg p-3 text-ink">
              <h3 className="mb-2 flex items-baseline justify-between gap-3 text-body-strong">
                {title}
                <span className="text-caption font-normal text-ink-muted tabular-nums">
                  {shots.length.toLocaleString('en-US')} {map === 'goals' ? 'goals' : 'attempts'}
                </span>
              </h3>
              <Rink shots={shots} mode={map === 'goals' ? 'shots' : map} heatMax={heatMax} label={title} />
            </div>
          ))}
        </div>
      )}
      {map === 'heat' && data && games > 0 && heatMax >= 0.01 && (
        <p className="mt-2 text-caption text-ink-muted">
          Both maps share one scale, so brighter means more. Full colour is {(heatMax / games).toFixed(2)} unblocked
          attempts per game from a 5 ft square.
        </p>
      )}
    </section>
  )
}
