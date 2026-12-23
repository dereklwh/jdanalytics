import { Link, useParams } from 'react-router-dom'
import { Button, EmptyState, Loading, PageShell } from '../components/ui'
import ApiError from '../features/discover/ApiError'
import SeasonSwitch from '../features/discover/SeasonSwitch'
import { useSeasons } from '../features/discover/useSeasons'
import TeamLogo from '../features/discover/TeamLogo'
import Drivers from '../features/teams/Drivers'
import Ranks from '../features/teams/Ranks'
import Schedule from '../features/teams/Schedule'
import SeasonForm from '../features/teams/SeasonForm'
import ShotMaps from '../features/teams/ShotMaps'
import { useApi } from '../hooks/useApi'
import { formatMetric, ordinal, seasonLabel } from '../utils/format'

export default function Team() {
  const abbr = (useParams().abbr ?? '').toUpperCase()
  const { season, latest, choose, suffix } = useSeasons()
  const team = useApi(`/teams/${encodeURIComponent(abbr)}${suffix}`)
  const metricsApi = useApi('/metrics')
  // Nothing from the last team or season stays up while the next one loads.
  const data = !team.loading && team.data?.team?.abbrev === abbr ? team.data : null
  const meta = metricsApi.data?.team

  let body
  if (team.status === 404) {
    body = (
      <EmptyState
        state="hockey-referee"
        title="Whistle. No team by that code."
        action={<Button variant="secondary" href="/teams">All teams</Button>}
      >
        Check the address, or pick a team from the standings.
      </EmptyState>
    )
  } else if (team.error || metricsApi.error) {
    const failed = team.error ? team : metricsApi
    body = <ApiError status={failed.status} onRetry={failed.retry} />
  } else if (!data || !meta) {
    body = <Loading />
  } else if (season && season !== latest && !data.games.length && !data.drivers.length) {
    body = (
      <EmptyState state="waiting" title={`No numbers for ${seasonLabel(season)}`}>
        Nothing is stored for the {data.team.name} that season. Pick another one.
      </EmptyState>
    )
  } else {
    body = <Sheet data={data} meta={meta} suffix={suffix} past={season != null && season !== latest} />
  }

  return (
    <PageShell active="teams">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-label">
          <Link to="/teams" className="text-link hover:underline">All teams</Link>
        </p>
        {team.status !== 404 && <SeasonSwitch season={season} latest={latest} onChoose={choose} />}
      </div>
      {body}
    </PageShell>
  )
}

function Sheet({ data, meta, suffix, past }) {
  const { team, record, metrics, games, drivers, schedule, season_id: season } = data
  const of = (id) => metrics.find((m) => m.id === id)
  const headline = ['xgf_pct', 'gf_gp', 'ga_gp']
    .map((id) => ({ ...of(id), ...meta.find((m) => m.id === id) }))
    .filter((m) => m.value != null)

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex items-center gap-4">
          <TeamLogo abbr={team.abbrev} className="size-16 sm:size-20" />
          <div>
            <h1 className="text-heading-1 text-ink">{team.name}</h1>
            <p className="text-body text-ink-muted tabular-nums">
              {record.wins == null ? 'Record: -' : `${record.wins}-${record.losses}-${record.ot_losses}, ${record.points} points`}
              {season ? `. ${seasonLabel(season)}` : ''}
            </p>
          </div>
        </div>
        <dl className="grid w-full grid-cols-3 gap-x-4 sm:flex sm:w-auto sm:gap-x-8">
          {headline.map((m) => (
            <div key={m.id} className="flex flex-col justify-between">
              <dt className="text-caption text-ink-muted">{m.label}</dt>
              <dd className="font-display text-heading-2 tabular-nums text-ink">
                {formatMetric(m.value, m.format)}
                <span className="ml-1.5 text-caption font-normal text-ink-muted">{ordinal(m.rank)}</span>
              </dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="mt-8 flex flex-col gap-10">
        <Ranks metrics={metrics} meta={meta} />
        <ShotMaps abbr={team.abbrev} games={games.length} suffix={suffix} />
        <SeasonForm abbr={team.abbrev} games={games} average={of('xgf_gp')?.league_avg} suffix={suffix} />
        <Drivers abbr={team.abbrev} drivers={drivers} season={season} suffix={suffix} />
        {!past && <Schedule games={schedule} />}
      </div>
      <p className="mt-8 text-caption text-ink-muted">
        xG is our own estimate of how often a shot like that scores.{' '}
        <Link to="/about/xg" className="text-link hover:underline">How it works</Link>
      </p>
    </>
  )
}
