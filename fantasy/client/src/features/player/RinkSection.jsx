import { useMemo } from 'react'
import Rink from '../../components/viz/Rink'
import { Button, SectionHeader } from '../../components/ui'
import { useHeldHeight } from '../../hooks/useHeldHeight'
import { useUrlState } from '../../hooks/useUrlState'
import RinkLoading from './RinkLoading'
import ShotFilters, { ViewSwitch } from './ShotFilters'
import { filterShots, readFilters, shotSummary, shotTypes } from './shots'

const NONE = []

// The always-dark band. `request` is the useApi result for the player's shots; `season` is the
// one on the page, so shots from any other aren't drawn under it.
export default function RinkSection({ name, goalie, season, request }) {
  const url = useUrlState()
  const filters = readFilters(url)
  const { view, result, strength, type, blocked } = filters
  const data = !request.stale && request.data?.season_id === season ? request.data : null
  const all = data?.shots ?? NONE
  const box = useHeldHeight(!data && !request.error)
  const shots = useMemo(
    () => filterShots(all, { view, result, strength, type, blocked }),
    [all, view, result, strength, type, blocked],
  )
  const types = useMemo(() => shotTypes(all.filter((s) => s.result !== 'block')), [all])
  const title = goalie ? 'Shots faced' : 'Shot map'

  return (
    <section data-theme="dark" aria-label={title} aria-busy={!data && !request.error} className="bg-bg py-6 text-ink">
      <div ref={box} className="mx-auto max-w-6xl px-4">
        <SectionHeader title={title} note="Attacking half, net at the top" action={<ViewSwitch view={view} set={url.set} />} />
        {request.error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 py-6 text-body text-ink-muted">
            The shot map didn&apos;t load.
            <Button variant="secondary" size="sm" onClick={request.retry}>Try again</Button>
          </div>
        ) : !data ? (
          <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
            <RinkLoading />
            <p role="status" className="text-body text-ink-muted">Loading shots…</p>
          </div>
        ) : !all.length ? (
          <p className="py-6 text-body text-ink-muted">No shots on file for this season.</p>
        ) : (
          <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
            <Rink
              shots={shots}
              mode={view}
              density={data.density}
              playerHours={data.player_hours}
              label={`${title} for ${name}`}
            />
            <div className="min-w-0">
              <p className="mb-3 border-b border-border pb-3 text-body tabular-nums text-ink">{shotSummary(shots, goalie)}</p>
              <ShotFilters filters={filters} set={url.set} types={types} goalie={goalie} />
              {view === 'heat' && (
                <p className="mt-2 text-label text-ink-muted">
                  {data.density && data.player_hours
                    ? 'Blue is where attempts run above the league average, orange below.'
                    : 'No league baseline here, so this shows where the shots come from.'}
                  {shots.length < 30 && ` Only ${shots.length} ${shots.length === 1 ? 'attempt' : 'attempts'} to go on, so read it lightly.`}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
