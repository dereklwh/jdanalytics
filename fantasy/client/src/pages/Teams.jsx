import { useEffect, useState } from 'react'
import { DataTable, EmptyState, ErrorState, Loading, PageShell } from '../components/ui'
import TeamScatterPlot from '../components/TeamScatterPlot'
import { useTheme } from '../theme/ThemeProvider'
import { getTeamLogoUrl, teamAbbrFromName } from '../utils/teamColors'

const API_BASE = import.meta.env.VITE_API_URL ?? ''

export default function Teams() {
  const { resolved: theme } = useTheme()
  const [standings, setStandings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const fetchStandings = async () => {
      try {
        setLoading(true)
        setError(null)

        const res = await fetch(`${API_BASE}/standings`)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)

        const data = await res.json()
        setStandings(data.standings ?? [])
      } catch (e) {
        console.error('Error fetching standings:', e)
        setError('Failed to load team standings')
      } finally {
        setLoading(false)
      }
    }

    fetchStandings()
  }, [reload])

  const columns = [
    {
      key: 'team_full_name',
      label: 'Team',
      strong: true,
      render: (team) => {
        const logoUrl = getTeamLogoUrl(team.team_abbrev || teamAbbrFromName(team.team_full_name), theme)
        return (
          <span className="inline-flex items-center gap-2">
            {logoUrl ? (
              <span className="grid h-6 w-6 place-items-center rounded-sm bg-surface-sunken">
                <img src={logoUrl} alt="" className="h-5 w-5" />
              </span>
            ) : null}
            {team.team_full_name}
          </span>
        )
      },
    },
    { key: 'games_played', label: 'GP', numeric: true, render: (t) => t.games_played ?? 0 },
    { key: 'record', label: 'Record', numeric: true, render: (t) => `${t.wins ?? 0}-${t.losses ?? 0}-${t.ot_losses ?? 0}` },
    { key: 'points', label: 'Pts', numeric: true, strong: true, render: (t) => t.points ?? 0 },
    { key: 'goals_for_per_game', label: 'GF/GP', numeric: true, render: (t) => formatNum(t.goals_for_per_game, 2) },
    { key: 'goals_against_per_game', label: 'GA/GP', numeric: true, render: (t) => formatNum(t.goals_against_per_game, 2) },
    { key: 'power_play_pct', label: 'PP%', numeric: true, render: (t) => formatPercent(t.power_play_pct, 1) },
    { key: 'penalty_kill_pct', label: 'PK%', numeric: true, render: (t) => formatPercent(t.penalty_kill_pct, 1) },
  ]

  return (
    <PageShell active="teams">
      <h1 className="text-heading-1 text-ink">Teams</h1>
      <p className="mt-1 text-caption text-ink-muted">League standings from the NHL API</p>

      {loading ? <Loading /> : null}
      {error ? <ErrorState onRetry={() => setReload((n) => n + 1)} /> : null}
      {!loading && !error && standings.length === 0 ? (
        <EmptyState state="resting" title="Season hasn't started">I'll be watching from the first faceoff.</EmptyState>
      ) : null}

      {!loading && !error && standings.length > 0 ? (
        <div className="mt-6 flex flex-col gap-6">
          <TeamScatterPlot standings={standings} />
          <DataTable columns={columns} rows={standings} rank />
        </div>
      ) : null}
    </PageShell>
  )
}

function formatNum(value, digits = 2) {
  if (value === null || value === undefined || value === '') return '-'
  const n = Number(value)
  if (Number.isNaN(n)) return '-'
  return n.toFixed(digits)
}

function formatPercent(value, digits = 1) {
  if (value === null || value === undefined || value === '') return '-'
  const n = Number(value)
  if (Number.isNaN(n)) return '-'
  const pct = n <= 1 ? n * 100 : n
  return `${pct.toFixed(digits)}%`
}
