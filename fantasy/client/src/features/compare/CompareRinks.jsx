import { useMemo } from 'react'
import Rink from '../../components/viz/Rink'
import { Button, SectionHeader } from '../../components/ui'
import { useHeldHeight } from '../../hooks/useHeldHeight'
import { useUrlState } from '../../hooks/useUrlState'
import RinkLoading from '../player/RinkLoading'
import ShotFilters, { ViewSwitch } from '../player/ShotFilters'
import { filterShots, readFilters, shotSummary, shotTypes } from '../player/shots'
import SeriesName from './SeriesName'

const NONE = []

export default function CompareRinks({ players, seasons, requests, goalie }) {
  const url = useUrlState()
  const filters = readFilters(url)
  // Only a response for the player and season on screen counts, here and in the shared shot types.
  const [dataA, dataB] = requests.map((r, i) => (!r.stale && r.data?.season_id === seasons[i] ? r.data : null))
  const shotsA = dataA?.shots
  const shotsB = dataB?.shots
  // Held too: the shared shot types shrink while only one side is in.
  const box = useHeldHeight(requests.some((r, i) => !(i ? dataB : dataA) && !r.error))
  const types = useMemo(
    () => shotTypes([...(shotsA ?? NONE), ...(shotsB ?? NONE)].filter((s) => s.result !== 'block')),
    [shotsA, shotsB],
  )

  return (
    <section data-theme="dark" aria-label={goalie ? 'Shots faced' : 'Shot maps'} className="bg-bg py-6 text-ink">
      <div ref={box} className="mx-auto max-w-6xl px-4">
        <SectionHeader title={goalie ? 'Shots faced' : 'Shot maps'} note="Attacking half, net at the top" action={<ViewSwitch view={filters.view} set={url.set} />} />
        <ShotFilters filters={filters} set={url.set} types={types} goalie={goalie} inline />
        <div className="mt-5 grid gap-x-10 gap-y-8 md:grid-cols-2">
          {players.map((player, i) => (
            <Side key={i} side={i ? 'b' : 'a'} name={player.name} request={requests[i]} data={i ? dataB : dataA} filters={filters} goalie={goalie} />
          ))}
        </div>
      </div>
    </section>
  )
}

function Side({ side, name, request, data, filters, goalie }) {
  const { view, result, strength, type, blocked } = filters
  const all = data?.shots ?? NONE
  const box = useHeldHeight(!data && !request.error)
  const shots = useMemo(
    () => filterShots(all, { view, result, strength, type, blocked }),
    [all, view, result, strength, type, blocked],
  )
  return (
    <div ref={box} className="min-w-0" aria-busy={!data && !request.error}>
      <SeriesName side={side} name={name} />
      {request.error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 py-6 text-body text-ink-muted">
          The shot map didn&apos;t load.
          <Button variant="secondary" size="sm" onClick={request.retry}>Try again</Button>
        </div>
      ) : !data ? (
        <>
          <p role="status" className="mt-1 mb-3 text-label text-ink-muted">Loading shots…</p>
          <RinkLoading />
        </>
      ) : (
        <>
          <p className="mt-1 mb-3 text-label tabular-nums text-ink-muted">
            {all.length ? shotSummary(shots, goalie) : 'No shots on file for this season.'}
          </p>
          <Rink
            shots={shots}
            mode={view}
            density={data.density}
            playerHours={data.player_hours}
            label={`${goalie ? 'Shots faced' : 'Shot map'} for ${name}`}
          />
        </>
      )}
    </div>
  )
}
