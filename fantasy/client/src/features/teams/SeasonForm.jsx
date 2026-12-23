import { Link } from 'react-router-dom'
import { SectionHeader, SegmentedControl } from '../../components/ui'
import RollingLine from '../../components/viz/RollingLine'
import { formatMetric, shortDate } from '../../utils/format'
import FormStrip from '../discover/FormStrip'
import { useUrlState } from '../../hooks/useUrlState'

const MEASURES = [{ value: 'xg', label: 'Chances (xG)' }, { value: 'goals', label: 'Goals' }]
const WINDOWS = [{ value: '5', label: '5 games' }, { value: '10', label: '10 games' }, { value: '20', label: '20 games' }]

function rolling(games, key, size) {
  return games.map((g, i) => {
    const window = games.slice(Math.max(0, i + 1 - size), i + 1).filter((x) => x[key] != null)
    // Fewer than three games is mostly noise.
    const value = window.length >= Math.min(3, games.length) ? window.reduce((t, x) => t + x[key], 0) / window.length : null
    return { date: g.date, value }
  }).filter((p) => p.value != null)
}

export default function SeasonForm({ abbr, games, average, suffix }) {
  const { params, patch: setParams } = useUrlState()
  const measure = params.get('measure') === 'goals' ? 'goals' : 'xg'
  const size = WINDOWS.some((w) => w.value === params.get('window')) ? params.get('window') : '10'
  // The _play counts leave out the goal a shootout winner is credited with.
  const [mine, theirs] = measure === 'xg' ? ['xgf', 'xga'] : ['gf_play', 'ga_play']
  const unit = measure === 'xg' ? 'xG' : 'Goals'

  return (
    <section>
      <SectionHeader
        title="Season form"
        note={`Average of the last ${size} games, fewer early in the season`}
        action={<FormStrip results={games.slice(-10).map((g) => g.result)} />}
      />
      <div className="mb-3 flex flex-wrap gap-3">
        <SegmentedControl label="Measure" accent={false} options={MEASURES} value={measure} onChange={(v) => setParams({ measure: v === 'xg' ? '' : v })} />
        <SegmentedControl label="Window" accent={false} options={WINDOWS} value={size} onChange={(v) => setParams({ window: v === '10' ? '' : v })} />
      </div>
      <RollingLine
        series={[
          { id: 'for', label: `${unit} for`, color: 'var(--data-1)', points: rolling(games, mine, Number(size)) },
          { id: 'against', label: `${unit} against`, color: 'var(--data-2)', points: rolling(games, theirs, Number(size)) },
        ]}
        baseline={measure === 'xg' ? average ?? null : null}
        baselineLabel="League average"
      />
      {games.length > 0 && (
        <details className="mt-3 border-y border-border">
          <summary className="cursor-pointer py-2.5 text-label font-semibold text-ink">Every game ({games.length})</summary>
          <div className="max-h-96 overflow-auto pb-2">
            <table className="w-full text-right text-table whitespace-nowrap tabular-nums">
              <thead className="text-caption text-ink-muted">
                <tr>
                  <th scope="col" className="py-1 text-left font-semibold">Game</th>
                  <th scope="col" className="px-2 py-1 font-semibold">Result</th>
                  <th scope="col" className="px-2 py-1 font-semibold">xG for</th>
                  <th scope="col" className="py-1 pl-2 font-semibold">xG against</th>
                </tr>
              </thead>
              <tbody>
                {[...games].reverse().map((g) => (
                  <tr key={g.game_id} className="border-t border-border">
                    <th scope="row" className="py-1.5 text-left font-normal text-ink-muted">
                      {shortDate(g.date)} {g.home ? 'vs' : 'at'}{' '}
                      <Link to={`/teams/${g.opponent}${suffix}`} className="text-link hover:underline">{g.opponent}</Link>
                    </th>
                    <td className="px-2 text-ink">{g.result} {g.gf}-{g.ga}</td>
                    <td className="px-2">{formatMetric(g.xgf, 'dec2')}</td>
                    <td className="pl-2">{formatMetric(g.xga, 'dec2')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="sr-only">Results for {abbr}, newest first.</p>
        </details>
      )}
    </section>
  )
}
