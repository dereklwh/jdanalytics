import { Link, useNavigate } from 'react-router-dom'
import TeamScatterPlot from '../components/TeamScatterPlot'
import { EmptyState, Loading, PageShell, SectionHeader } from '../components/ui'
import ApiError from '../features/discover/ApiError'
import { useUrlState } from '../hooks/useUrlState'
import StandingsTable from '../features/teams/StandingsTable'
import { SORTS, toRows } from '../features/teams/standings'
import { useApi } from '../hooks/useApi'

export default function Teams() {
  const navigate = useNavigate()
  const { params, patch: setParams } = useUrlState()
  const { data, error, status, loading, retry } = useApi('/standings')
  const sort = {
    key: SORTS.includes(params.get('sort')) ? params.get('sort') : 'points',
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
  }
  const standings = data?.standings ?? []
  const rows = toRows(standings)

  return (
    <PageShell active="teams">
      <h1 className="text-heading-1 text-ink">Teams</h1>
      <p className="mt-1 text-caption text-ink-muted">
        NHL standings with expected goals. <Link to="/about/xg" className="text-link hover:underline">What is xG?</Link>
      </p>

      {error ? (
        <ApiError status={status} onRetry={retry} />
      ) : loading && !data ? (
        <Loading />
      ) : !rows.length ? (
        <EmptyState state="hockey-stick" title="Season hasn't started">I'll be watching from the first faceoff.</EmptyState>
      ) : (
        <div className="mt-6 flex flex-col gap-10">
          <section>
            <SectionHeader title="Standings" note="Pick a team for shot maps and form" />
            <StandingsTable
              rows={rows}
              sort={sort}
              onSort={({ key, dir }) => setParams({ sort: key === 'points' ? '' : key, dir: dir === 'asc' ? 'asc' : '' })}
            />
            <p className="mt-3 max-w-2xl text-caption text-ink-muted">
              xG share is the part of all chances, weighted by quality, that belongs to the team. Last 10 shows the same
              share over rolling 10-game stretches, with the dashed line at an even split. GAx is goals scored beyond
              the chances; GSAx is goals the goalies saved beyond them. Blue is above the middle of the league, orange
              below.
            </p>
          </section>
          <section>
            <SectionHeader title="Scoring and defending" note="Goals per game. Bigger marks have more points" />
            <TeamScatterPlot standings={standings} onSelect={(abbr) => navigate(`/teams/${abbr}`)} />
          </section>
        </div>
      )}
    </PageShell>
  )
}
