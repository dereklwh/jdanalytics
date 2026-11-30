import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { AnimatedNumber, Button, PageShell, Card, Chip, Scout, SegmentedControl, StatTile, DataTable, Loading, EmptyState, ErrorState } from '../components/ui'
import PerformanceTrend from '../components/PerformanceTrend'
import PlayerRadarChart from '../components/PlayerRadarChart'
import { useTheme } from '../theme/ThemeProvider'
import { getTeamColors, chartTeamColor, getTeamLogoUrl } from '../utils/teamColors'
import { seasonDelta } from '../utils/seasonDelta'
import { careerTotals } from '../utils/career'

const API_BASE = import.meta.env.VITE_API_URL ?? ''

export default function PlayerDetail() {
  const { id } = useParams()
  const { resolved } = useTheme()
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reload, setReload] = useState(0)
  const [radarContext, setRadarContext] = useState(null)
  const [radarLoading, setRadarLoading] = useState(false)
  const [radarError, setRadarError] = useState(null)
  const [copied, setCopied] = useState(false)
  const [seasonView, setSeasonView] = useState('current')

  useEffect(() => {
    const fetchPlayer = async () => {
      try {
        setLoading(true)
        setError(null)
        setSeasonView('current')
        const res = await fetch(`${API_BASE}/players/${id}/detail`)
        if (!res.ok) {
          if (res.status === 404) {
            throw new Error('Player not found')
          }
          throw new Error(`HTTP ${res.status}`)
        }
        const data = await res.json()
        setDetail(data)
      } catch (e) {
        console.error('Error fetching player detail:', e)
        setError(e.message)
      } finally {
        setLoading(false)
      }
    }
    fetchPlayer()
  }, [id, reload])

  useEffect(() => {
    const seasonType = detail?.season_type
    if (!seasonType) return

    const controller = new AbortController()

    const fetchRadarContext = async () => {
      try {
        setRadarLoading(true)
        setRadarError(null)
        setRadarContext(null)

        const params = new URLSearchParams({ season_type: seasonType })
        const res = await fetch(`${API_BASE}/player-radar-context?${params}`, {
          signal: controller.signal,
        })
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`)
        }
        const data = await res.json()
        setRadarContext(data)
      } catch (e) {
        if (e.name === 'AbortError') return
        console.error('Error fetching radar context:', e)
        setRadarError('Unable to load radar context')
      } finally {
        if (!controller.signal.aborted) {
          setRadarLoading(false)
        }
      }
    }

    fetchRadarContext()
    return () => controller.abort()
  }, [detail?.season_type, id])

  if (loading) {
    return (
      <PageShell>
        <Loading />
      </PageShell>
    )
  }

  if (error === 'Player not found' || (!error && !detail?.player)) {
    return (
      <PageShell>
        <EmptyState
          state="thinking"
          title="No one by that name in my notebook"
          action={<Button variant="secondary" href="/players">Browse players</Button>}
        >
          This player isn't in the current data.
        </EmptyState>
      </PageShell>
    )
  }

  if (error) {
    return (
      <PageShell>
        <ErrorState onRetry={() => setReload((n) => n + 1)} />
      </PageShell>
    )
  }

  const { player, season_type, season, previous_season, career, form_last_5, home_away_splits, recent_games } = detail
  const hasPrevious = Number(previous_season?.games_played) > 0
  const showingPrevious = hasPrevious && seasonView === 'previous'
  const shown = showingPrevious ? previous_season : season
  const vsLast = (field, kind) => {
    if (showingPrevious) return {}
    const d = seasonDelta(season, previous_season, field, kind)
    if (!d) return {}
    return {
      delta: d.delta,
      deltaFormat: d.format,
      deltaLabel: kind === 'perGame' ? 'per game vs last season' : 'vs last season',
    }
  }
  const isGoalie = season_type === 'goalie'
  const teamColor = chartTeamColor(getTeamColors(player.teamAbbr), resolved)

  const gameColumns = [
    { key: 'game_date', label: 'Date' },
    { key: 'opponent_abbrev', label: 'Opp' },
    { key: 'home_road', label: 'H/A', render: (g) => (g.home_road === 'R' ? 'A' : g.home_road) },
    ...(isGoalie
      ? [
          { key: 'goals_against', label: 'GA', numeric: true },
          { key: 'saves', label: 'Saves', numeric: true },
          { key: 'save_pct', label: 'SV%', numeric: true, render: (g) => formatDec(g.save_pct, 3) },
          { key: 'decision', label: 'Decision' },
        ]
      : [
          { key: 'goals', label: 'G', numeric: true },
          { key: 'assists', label: 'A', numeric: true },
          { key: 'points', label: 'PTS', numeric: true, strong: true },
          { key: 'shots', label: 'Shots', numeric: true },
        ]),
    { key: 'toi', label: 'TOI', numeric: true },
  ]
  const numericDefaults = ['goals_against', 'saves', 'goals', 'assists', 'points', 'shots']
  const gameRows = (recent_games ?? []).map((g) => {
    const row = { ...g, id: g.game_id }
    for (const key of ['game_date', 'opponent_abbrev', 'home_road', 'decision', 'toi']) row[key] = g[key] ?? '-'
    for (const key of numericDefaults) row[key] = g[key] ?? 0
    return row
  })

  const careerSeasons = [...(career ?? [])].sort((a, b) => a.season_id - b.season_id)
  const careerRows = [
    ...careerSeasons.map((r) => ({ ...r, id: r.season_id, label: seasonLabel(r.season_id), team: (r.team_abbrev ?? '-').split(',').join(' / ') })),
    ...(careerSeasons.length > 1 ? [{ ...careerTotals(careerSeasons, isGoalie), id: 'total', label: 'Total', team: '', total: true }] : []),
  ]
  const strongIfTotal = (render) => (r) => (r.total ? <span className="font-semibold text-ink">{render(r)}</span> : render(r))
  const careerColumns = [
    { key: 'label', label: 'Season', render: strongIfTotal((r) => r.label) },
    { key: 'team', label: 'Team' },
    { key: 'games_played', label: 'GP', numeric: true, render: strongIfTotal((r) => n0(r.games_played)) },
    ...(isGoalie
      ? [
          { key: 'record', label: 'W-L-OT', numeric: true, render: strongIfTotal((r) => goalieRecord(r)) },
          { key: 'save_pct', label: 'SV%', numeric: true, render: strongIfTotal((r) => formatDec(r.save_pct, 3)) },
          { key: 'goals_against_average', label: 'GAA', numeric: true, render: strongIfTotal((r) => formatDec(r.goals_against_average, 2)) },
          { key: 'shutouts', label: 'SO', numeric: true, render: strongIfTotal((r) => n0(r.shutouts)) },
        ]
      : [
          { key: 'goals', label: 'G', numeric: true, render: strongIfTotal((r) => n0(r.goals)) },
          { key: 'assists', label: 'A', numeric: true, render: strongIfTotal((r) => n0(r.assists)) },
          { key: 'points', label: 'PTS', numeric: true, strong: true, render: (r) => n0(r.points) },
          { key: 'plus_minus', label: '+/-', numeric: true, render: strongIfTotal((r) => signed(r.plus_minus)) },
          { key: 'points_per_game', label: 'P/GP', numeric: true, render: strongIfTotal((r) => formatDec(r.points_per_game, 2)) },
        ]),
  ]
  const firstSeason = careerSeasons[0]?.season_id

  return (
    <PageShell>
      <Link to="/players" className="text-label text-link hover:underline">
        &larr; Back to Players
      </Link>

      <section className="relative mt-4 overflow-hidden rounded-lg border border-border bg-surface p-6 shadow-sm">
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(window.location.href).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            })
          }}
          className="absolute right-4 top-4 cursor-pointer rounded-md p-2 text-ink-muted transition-colors hover:bg-surface-sunken hover:text-ink"
          title="Copy link to share"
          aria-label="Copy link to share"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
        </button>
        {copied && (
          <div role="status" className="absolute right-4 top-14 animate-fade-in rounded-md border border-border bg-surface px-3 py-1.5 text-label text-ink shadow-md">
            Link copied
          </div>
        )}
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          {player.headshot && (
            <div className="overflow-hidden rounded-lg border-2 border-border bg-surface-sunken">
              <img
                src={player.headshot}
                alt={`${player.firstName} ${player.lastName}`}
                className="block h-36 w-36 object-cover"
              />
            </div>
          )}
          <div className="text-center sm:text-left">
            <h1 className="text-display-lg text-ink">
              {player.firstName} {player.lastName}
            </h1>
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <Chip>{player.position}</Chip>
              <Chip>
                {player.teamAbbr && <img src={getTeamLogoUrl(player.teamAbbr, resolved)} alt="" className="h-3.5 w-3.5" />}
                {player.teamAbbr}
              </Chip>
            </div>
          </div>
        </div>
      </section>

      <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-heading-2 text-ink">Season Snapshot</h2>
          {showingPrevious && previous_season.team_abbrev ? (
            <p className="mt-1 text-caption text-ink-muted">With {previous_season.team_abbrev.split(',').join(' / ')}</p>
          ) : null}
        </div>
        {hasPrevious ? (
          <SegmentedControl
            label="Season"
            accent={false}
            value={seasonView}
            onChange={setSeasonView}
            options={[
              { value: 'previous', label: seasonLabel(previous_season.season_id) },
              { value: 'current', label: seasonLabel(season?.season_id) },
            ]}
          />
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatTile label="Games Played" value={shown?.games_played ?? 0} />
        {isGoalie ? (
          <>
            <StatTile label="Save %" value={formatDec(shown?.save_pct, 3)} highlight {...vsLast('save_pct', 'diff')} />
            <StatTile label="GAA" value={formatDec(shown?.goals_against_average, 2)} lowerIsBetter {...vsLast('goals_against_average', 'diff')} />
            <StatTile label="Record" value={goalieRecord(shown)} />
          </>
        ) : (
          <>
            <StatTile label="Points" value={shown?.points ?? 0} highlight {...vsLast('points', 'perGame')} />
            <StatTile label="Goals" value={shown?.goals ?? 0} {...vsLast('goals', 'perGame')} />
            <StatTile label="Assists" value={shown?.assists ?? 0} {...vsLast('assists', 'perGame')} />
          </>
        )}
      </div>

      <Card title="Advanced Season Stats" className="mt-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(isGoalie ? getAdvancedGoalieMetrics(shown) : getAdvancedSkaterMetrics(shown)).map((metric) => (
            <Metric key={metric.label} label={metric.label} value={metric.value} />
          ))}
        </div>
      </Card>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Last 5 Form">
          <div className="grid grid-cols-2 gap-3">
            <Metric label="Games" value={form_last_5?.games} />
            {isGoalie ? (
              <>
                <Metric label="Record" value={`${form_last_5?.wins ?? 0}-${form_last_5?.losses ?? 0}-${form_last_5?.ot_losses ?? 0}`} />
                <Metric label="Save %" value={formatDec(form_last_5?.save_pct, 3)} />
                <Metric label="GAA" value={formatDec(form_last_5?.gaa, 2)} />
              </>
            ) : (
              <>
                <Metric label="Goals" value={form_last_5?.goals} />
                <Metric label="Assists" value={form_last_5?.assists} />
                <Metric label="Points" value={form_last_5?.points} />
                <Metric label="P/GP" value={formatDec(form_last_5?.points_per_game, 2)} />
              </>
            )}
          </div>
        </Card>

        <Card title="Home / Away Splits">
          <div className="grid grid-cols-2 gap-3">
            <Metric label="Home GP" value={home_away_splits?.home?.games} />
            <Metric label="Away GP" value={home_away_splits?.away?.games} />
            {isGoalie ? (
              <>
                <Metric label="Home SV%" value={formatDec(home_away_splits?.home?.save_pct, 3)} />
                <Metric label="Away SV%" value={formatDec(home_away_splits?.away?.save_pct, 3)} />
                <Metric label="Home GAA" value={formatDec(home_away_splits?.home?.gaa, 2)} />
                <Metric label="Away GAA" value={formatDec(home_away_splits?.away?.gaa, 2)} />
              </>
            ) : (
              <>
                <Metric label="Home P/GP" value={formatDec(home_away_splits?.home?.points_per_game, 2)} />
                <Metric label="Away P/GP" value={formatDec(home_away_splits?.away?.points_per_game, 2)} />
                <Metric label="Home Points" value={home_away_splits?.home?.points} />
                <Metric label="Away Points" value={home_away_splits?.away?.points} />
              </>
            )}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Bio">
          <div className="grid grid-cols-2 gap-3">
            <Metric label="Birth Date" value={player.birthDate ?? '-'} />
            <Metric label="Birth Place" value={birthPlace(player)} />
            <Metric label="Height (cm)" value={player.heightCm ?? '-'} />
            <Metric label="Weight (kg)" value={player.weightKg ?? '-'} />
            <Metric label="Shoots/Catches" value={player.shootsCatches ?? '-'} />
          </div>
        </Card>

        <Card title="Draft">
          <div className="grid grid-cols-2 gap-3">
            <Metric label="Draft Year" value={player.draftYear ?? '-'} />
            <Metric label="Draft Round" value={player.draftRound ?? '-'} />
            <Metric label="Overall Pick" value={player.draftOverallPick ?? '-'} />
          </div>
        </Card>
      </div>

      <div className="mt-6">
        <PerformanceTrend games={recent_games ?? []} isGoalie={isGoalie} teamColor={teamColor} />
      </div>

      <div className="mt-6">
        <PlayerRadarChart
          season={season}
          seasonType={season_type}
          leaguePlayers={radarContext?.players ?? []}
          seasonId={radarContext?.season_id}
          teamColor={teamColor}
          loading={radarLoading}
          error={radarError}
        />
      </div>

      {/* TODO(#8): Add season game heatmap/timeline below trend/radar when backend supports configurable game-log window. */}
      <Card title="Recent Games" className="mt-6">
        {gameRows.length ? (
          <DataTable columns={gameColumns} rows={gameRows} />
        ) : (
          <EmptyState state="hockey-stick" title="No games yet this season">I'll be watching from the first faceoff.</EmptyState>
        )}
      </Card>

      {careerRows.length ? (
        <Card
          title="Career"
          className="mt-6"
          action={<p className="text-caption text-ink-muted">Regular season</p>}
        >
          {/* One Scout per screen: the no-games empty state above already uses it. */}
          {gameRows.length ? (
            <div className="mb-4 flex items-center gap-3 rounded-md bg-surface-sunken px-4 py-3">
              <Scout state="waiting" height={48} title="" className="shrink-0" />
              <p className="text-body text-ink-muted">
                My notebook starts in {seasonLabel(firstSeason)}. Earlier seasons aren't in yet.
              </p>
            </div>
          ) : (
            <p className="mb-4 text-body text-ink-muted">Seasons on file start in {seasonLabel(firstSeason)}.</p>
          )}
          <DataTable columns={careerColumns} rows={careerRows} />
        </Card>
      ) : null}
    </PageShell>
  )
}

function Metric({ label, value }) {
  return (
    <div>
      <p className="text-caption text-ink-muted">{label}</p>
      <p className="text-body-strong tabular-nums text-ink">{value == null ? '-' : <AnimatedNumber value={value} />}</p>
    </div>
  )
}

const n0 = (v) => (v == null || v === '' ? 0 : v)
const signed = (v) => (Number(v) > 0 ? `+${v}` : `${n0(v)}`)

// 20252026 -> 2025-26
function seasonLabel(seasonId) {
  const text = String(seasonId ?? '')
  return text.length === 8 ? `${text.slice(0, 4)}-${text.slice(6)}` : text
}

function formatDec(value, digits = 2) {
  if (value === null || value === undefined || value === '') return '-'
  const n = Number(value)
  if (Number.isNaN(n)) return '-'
  return n.toFixed(digits)
}

function goalieRecord(season) {
  if (!season) return '0-0-0'
  return `${season.wins ?? 0}-${season.losses ?? 0}-${season.ot_losses ?? 0}`
}

function birthPlace(player) {
  const parts = [player.birthCity, player.birthCountry].filter(Boolean)
  return parts.length ? parts.join(', ') : '-'
}

function getAdvancedSkaterMetrics(season) {
  return [
    { label: 'Plus/Minus', value: formatSigned(season?.plus_minus) },
    { label: 'Shooting %', value: formatPercent(season?.shooting_pct, 1) },
    { label: 'TOI / GP', value: formatDec(season?.toi_per_game, 2) },
    { label: 'Faceoff Win %', value: formatPercent(season?.faceoff_win_pct, 1) },
    { label: 'PP Goals', value: season?.power_play_goals ?? 0 },
    { label: 'PP Points', value: season?.pp_points ?? 0 },
    { label: 'SH Goals', value: season?.sh_goals ?? 0 },
    { label: 'SH Points', value: season?.sh_points ?? 0 },
    { label: 'EV Goals', value: season?.ev_goals ?? 0 },
    { label: 'EV Points', value: season?.ev_points ?? 0 },
    { label: 'GWG', value: season?.game_winning_goals ?? 0 },
    { label: 'Shots', value: season?.shots ?? 0 },
  ]
}

function getAdvancedGoalieMetrics(season) {
  return [
    { label: 'Shutouts', value: season?.shutouts ?? 0 },
    { label: 'Record', value: goalieRecord(season) },
    { label: 'Games Started', value: season?.games_started ?? 0 },
    { label: 'Save %', value: formatPercent(season?.save_pct, 1) },
    { label: 'GAA', value: formatDec(season?.goals_against_average, 2) },
    { label: 'Shots Against', value: season?.shots_against ?? 0 },
    { label: 'Goals Against', value: season?.goals_against ?? 0 },
    { label: 'TOI', value: season?.toi ?? '-' },
  ]
}

function formatPercent(value, digits = 1) {
  if (value === null || value === undefined || value === '') return '-'
  const n = Number(value)
  if (Number.isNaN(n)) return '-'
  const pct = n <= 1 ? n * 100 : n
  return `${pct.toFixed(digits)}%`
}

function formatSigned(value) {
  if (value === null || value === undefined || value === '') return '-'
  const n = Number(value)
  if (Number.isNaN(n)) return '-'
  if (n > 0) return `+${n}`
  return `${n}`
}
