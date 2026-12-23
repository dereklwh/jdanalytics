import { useParams } from 'react-router-dom'
import { Button, EmptyState, Loading, PageShell } from '../components/ui'
import Bio from '../features/player/Bio'
import Career from '../features/player/Career'
import FormSection from '../features/player/FormSection'
import GameLog from '../features/player/GameLog'
import LoadFailure from '../features/player/LoadFailure'
import PercentileSection from '../features/player/PercentileSection'
import PlayerHeader from '../features/player/PlayerHeader'
import RinkSection from '../features/player/RinkSection'
import SeasonStrip from '../features/player/SeasonStrip'
import Splits from '../features/player/Splits'
import { useApi } from '../hooks/useApi'
import { useUrlState } from '../hooks/useUrlState'

export default function PlayerDetail() {
  const { id } = useParams()
  // A new player starts from a clean slate instead of showing the last one while loading.
  return <Player key={id} id={id} />
}

const WRAP = 'mx-auto w-full max-w-6xl px-4'

function Player({ id }) {
  const { params, set } = useUrlState()
  const season = /^\d{8}$/.test(params.get('season')) ? params.get('season') : null
  const query = season ? `?season=${season}` : ''
  const profileRequest = useApi(/^\d+$/.test(id) ? `/players/${id}/profile${query}` : null)
  const shotsRequest = useApi(/^\d+$/.test(id) ? `/players/${id}/shots${query}` : null)
  const catalogue = useApi('/metrics')
  const { data: profile, status } = profileRequest

  if (!/^\d+$/.test(id) || status === 404 || status === 422) {
    return (
      <PageShell>
        <EmptyState
          state="thinking"
          title="No one by that name in my notebook"
          action={<Button variant="secondary" href="/players">Browse players</Button>}
        >
          This player isn&apos;t in the current data.
        </EmptyState>
      </PageShell>
    )
  }
  const failed = profileRequest.error ? profileRequest : catalogue.error ? catalogue : null
  if (failed) {
    return (
      <PageShell>
        <LoadFailure request={failed} />
      </PageShell>
    )
  }
  if (!profile || !catalogue.data) {
    return (
      <PageShell>
        <Loading />
      </PageShell>
    )
  }

  const goalie = profile.is_goalie
  const { games } = profile
  const played = games.length > 0

  return (
    <PageShell bleed>
      <div aria-busy={profileRequest.loading} className={profileRequest.loading ? 'opacity-60' : undefined}>
        <div className={`${WRAP} flex flex-col gap-8 pb-8`}>
          <PlayerHeader profile={profile} onSeason={(s) => set('season', s === profile.seasons[0] ? null : String(s))} />
          {played ? (
            <PercentileSection profile={profile} catalogue={catalogue.data[goalie ? 'goalie' : 'skater']} />
          ) : (
            <EmptyState state="hockey-stick" title="No games in this season">I&apos;ll be watching from the first faceoff.</EmptyState>
          )}
        </div>
        {played && <RinkSection name={profile.player.name} goalie={goalie} season={profile.season_id} request={shotsRequest} />}
        <div className={`${WRAP} flex flex-col gap-10 pt-8`}>
          {played && (
            <>
              <FormSection games={games} goalie={goalie} />
              <SeasonStrip key={profile.season_id} games={games} goalie={goalie} />
              <Splits games={games} goalie={goalie} officialSavePct={profile.metrics.find((m) => m.id === 'save_pct')?.value} />
              <GameLog games={games} goalie={goalie} />
            </>
          )}
          <div className="grid gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
            {profile.career?.seasons.length ? <div className="min-w-0"><Career career={profile.career} goalie={goalie} /></div> : <div />}
            <Bio player={profile.player} />
          </div>
        </div>
      </div>
    </PageShell>
  )
}
