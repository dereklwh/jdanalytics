import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar, Button, EmptyState, Loading, PageShell, SegmentedControl } from '../components/ui'
import CompareForm from '../features/compare/CompareForm'
import CompareRinks from '../features/compare/CompareRinks'
import CompareSliders from '../features/compare/CompareSliders'
import PlayerPicker from '../features/compare/PlayerPicker'
import SeriesName from '../features/compare/SeriesName'
import LoadFailure from '../features/player/LoadFailure'
import { useApi } from '../hooks/useApi'
import { useHeldHeight } from '../hooks/useHeldHeight'
import { useUrlState } from '../hooks/useUrlState'
import { seasonLabel } from '../utils/format'

const WRAP = 'mx-auto w-full max-w-6xl px-4'
const NONE = []

const asId = (v) => (/^\d+$/.test(v) ? Number(v) : null)

// One chosen player's profile. `known` is the right player, maybe for the season just left;
// `profile` also matches the season asked for.
function useProfile(id, query) {
  const request = useApi(id ? `/players/${id}/profile${query}` : null)
  const known = request.data?.player.id === id ? request.data : null
  return { request, known, profile: request.stale ? null : known }
}

export default function Compare() {
  const { params, set } = useUrlState()
  const a = asId(params.get('a'))
  const b = asId(params.get('b'))
  const asked = /^\d{8}$/.test(params.get('season')) ? Number(params.get('season')) : null

  // Without a chosen season, two players whose latest seasons differ meet in the last one both played.
  const [pinned, setPinned] = useState(null)
  const season = asked ?? pinned
  const query = season ? `?season=${season}` : ''
  const first = useProfile(a, query)
  const second = useProfile(b, query)
  const common = first.known && second.known
    ? first.known.seasons.filter((s) => second.known.seasons.includes(s))
    : NONE
  const meet = common[0] && (common[0] !== first.known.seasons[0] || common[0] !== second.known.seasons[0]) ? common[0] : null
  // `meet` depends only on each player's season list, so this settles after one refetch.
  const settled = first.known && second.known ? meet : a && b ? pinned : null
  if (settled !== pinned) setPinned(settled)

  const shotsA = useApi(a ? `/players/${a}/shots${query}` : null)
  const shotsB = useApi(b ? `/players/${b}/shots${query}` : null)
  const skaters = useApi('/leaders?group=S')
  const goalies = useApi('/leaders?group=G')
  const catalogue = useApi('/metrics')
  const players = [...(skaters.data?.players ?? []), ...(goalies.data?.players ?? [])]
    .sort((x, y) => (y.points ?? -1) - (x.points ?? -1))

  const failed = [first.request, second.request, catalogue].find((r) => r.error && r.status !== 404)
  const unknown = first.request.status === 404 || second.request.status === 404
  const ready = first.profile && second.profile && catalogue.data
  const mixed = ready && first.profile.is_goalie !== second.profile.is_goalie
  const goalie = ready && first.profile.is_goalie

  let body = null
  if (failed) body = <LoadFailure request={failed} />
  else if (unknown) {
    body = <EmptyState state="thinking" title="One of those players isn't in my notebook">Pick again from the search.</EmptyState>
  } else if (!a || !b) {
    body = <EmptyState state="waiting" title={a || b ? 'Now pick a second player' : 'Pick two players'}>Side by side, from above.</EmptyState>
  } else if (mixed) {
    body = (
      <EmptyState state="thinking" title="A goalie and a skater can't be compared">
        They are measured on different things. Pick two skaters or two goalies.
      </EmptyState>
    )
  }

  // Never one player's or season's numbers beside another's: wait until both match the URL.
  const pending = !body && !ready
  // Held until the shot maps are in too, so the page keeps its length and scroll position.
  const box = useHeldHeight(!body && (!ready || shotsA.loading || shotsB.loading))

  return (
    <PageShell bleed active="compare">
      <div className={`${WRAP} flex flex-col gap-4 pb-8`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-heading-1 text-ink">Compare</h1>
          {common.length > 1 && !mixed && (
            <SegmentedControl
              label="Season"
              accent={false}
              options={[...common].reverse().map((s) => ({ value: s, label: seasonLabel(s) }))}
              value={season ?? first.known.season_id}
              onChange={(s) => set('season', String(s))}
            />
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {[['a', 'First player', a, first], ['b', 'Second player', b, second]].map(([key, label, id, side]) => (
            <div key={key} className="min-w-0">
              <PlayerPicker
                label={label}
                players={players}
                loading={skaters.loading || goalies.loading}
                selected={side.known?.player ?? players.find((p) => p.id === id)}
                onPick={(picked) => set(key, String(picked))}
              />
              {side.profile
                ? <Summary side={key} profile={side.profile} />
                : id && !body && <p className="mt-3 flex h-14 items-center text-label text-ink-muted">Loading…</p>}
            </div>
          ))}
        </div>
        {(skaters.error || goalies.error) && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-label text-ink-muted">
            The player search didn&apos;t load.
            <Button variant="secondary" size="sm" onClick={() => { skaters.retry(); goalies.retry() }}>Try again</Button>
          </div>
        )}
        {body}
      </div>
      <div ref={box} aria-busy={pending}>
        {pending && <div className={WRAP}><Loading /></div>}
        {!body && ready && (
          <>
            <div className={`${WRAP} pb-8`}>
              <CompareSliders a={first.profile} b={second.profile} catalogue={catalogue.data[goalie ? 'goalie' : 'skater']} />
            </div>
            <CompareRinks
              players={[first.profile.player, second.profile.player]}
              seasons={[first.profile.season_id, second.profile.season_id]}
              requests={[shotsA, shotsB]}
              goalie={goalie}
            />
            <div className={`${WRAP} pt-8`}>
              <CompareForm a={first.profile} b={second.profile} goalie={goalie} />
            </div>
          </>
        )}
      </div>
    </PageShell>
  )
}

function Summary({ side, profile }) {
  const { player, games_played: gp, totals, season_id: season } = profile
  const line = profile.is_goalie
    ? `${totals.wins ?? '-'}-${totals.losses ?? '-'}-${totals.ot_losses ?? '-'}`
    : `${totals.goals ?? '-'} G, ${totals.assists ?? '-'} A, ${totals.points ?? '-'} PTS`
  return (
    <div className="mt-3 flex items-center gap-3">
      <Avatar src={player.headshot} name={player.name} className="size-14 text-[18px]" />
      <div className="min-w-0">
        <Link to={`/players/${player.id}`} className="block max-w-full rounded-sm hover:underline">
          <SeriesName side={side} name={player.name} />
        </Link>
        <p className="text-label tabular-nums text-ink-muted">
          {player.position} {player.team}, {seasonLabel(season)}: {gp} GP, {line}
        </p>
      </div>
    </div>
  )
}
