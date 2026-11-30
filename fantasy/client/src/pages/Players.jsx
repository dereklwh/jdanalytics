import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Button, DataTable, DeltaChip, EmptyState, ErrorState, Loading, PageShell, PlayerCard, SearchInput, SegmentedControl, Select,
} from '../components/ui'
import { useTheme } from '../theme/ThemeProvider'
import { getTeamLogoUrl } from '../utils/teamColors'

// d3-force is only needed for the bubble view; defer it until that mode is opened.
const BubbleView = lazy(() => import('../components/BubbleView'))

const API_BASE = import.meta.env.VITE_API_URL ?? ''

const POSITIONS = [
  { value: '', label: 'All Positions' },
  { value: 'C', label: 'Center' },
  { value: 'L', label: 'Left Wing' },
  { value: 'R', label: 'Right Wing' },
  { value: 'D', label: 'Defense' },
  { value: 'G', label: 'Goalie' },
]

const SORT_OPTIONS = [
  { value: 'points', label: 'Points' },
  { value: 'goals', label: 'Goals' },
  { value: 'assists', label: 'Assists' },
  { value: 'gamesPlayed', label: 'Games Played' },
  { value: 'firstName', label: 'Name' },
]
const PACE = 'pointsPaceChange'
// Only season stats have a previous season to compare against.
const PACE_OPTION = { value: PACE, label: 'Points pace vs last season' }
const formatPct = (v) => `${v}%`

function PaceChip({ value }) {
  if (value == null) return <span className="text-caption text-ink-subtle" title="Needs 10+ GP this season and last">-</span>
  return <DeltaChip delta={value} format={formatPct} />
}

const VIEW_OPTIONS = [
  { value: 'grid', label: 'Grid' },
  { value: 'compact', label: 'Table' },
  { value: 'bubble', label: 'Bubble' },
]

const SCOPE_OPTIONS = [
  { value: 'season', label: 'Season Stats' },
  { value: 'career', label: 'Career Stats' },
]

const playerId = (p) => p.id ?? p['Player ID']

export default function Players() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { resolved: theme } = useTheme()
  const [players, setPlayers] = useState([])
  const [searchText, setSearchText] = useState(() => params.get('q') ?? '')
  const [debouncedSearchText, setDebouncedSearchText] = useState(() => params.get('q') ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [reload, setReload] = useState(0)
  const [statsScope, setStatsScope] = useState('season')

  const [page, setPage] = useState(1)
  const [limit] = useState(20)
  const [total, setTotal] = useState(0)

  // Filter and sort state
  const [position, setPosition] = useState('')
  const [team, setTeam] = useState(() => params.get('team') ?? '')
  const [sortBy, setSortBy] = useState('points')
  const [sortOrder, setSortOrder] = useState('desc')
  const [teams, setTeams] = useState([])
  const [viewMode, setViewMode] = useState('grid')
  const requestSeqRef = useRef(0)
  // TODO(#5): Add compare selection state (2-3 players) and action to open `/compare`.

  // Fetch teams list on mount
  useEffect(() => {
    const controller = new AbortController()
    const fetchTeams = async () => {
      try {
        const res = await fetch(`${API_BASE}/teams`, { signal: controller.signal })
        if (res.ok) {
          const data = await res.json()
          if (!controller.signal.aborted) {
            setTeams(data.teams || [])
          }
        }
      } catch (e) {
        if (e.name === 'AbortError') return
        console.error('Error fetching teams:', e)
      }
    }
    fetchTeams()
    return () => controller.abort()
  }, [])

  // Debounce search so rapid typing doesn't spam the API
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchText(searchText)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchText])

  // Fetch players whenever page/query changes
  useEffect(() => {
    const controller = new AbortController()
    const requestId = ++requestSeqRef.current

    const fetchPlayers = async () => {
      try {
        setLoading(true)
        setError(null)

        const params = new URLSearchParams({
          q: debouncedSearchText,
          page: String(page),
          limit: String(limit),
          position,
          team,
          sort_by: sortBy,
          sort_order: sortOrder,
          stats_scope: statsScope,
        })
        const res = await fetch(`${API_BASE}/players?${params}`, { signal: controller.signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)

        const data = await res.json()
        if (controller.signal.aborted || requestId !== requestSeqRef.current) return
        setPlayers(data.data)
        setTotal(data.total)
      } catch (e) {
        if (e.name === 'AbortError') return
        if (requestId !== requestSeqRef.current) return
        console.error('Error fetching players:', e)
        setError('Failed to load players')
      } finally {
        if (!controller.signal.aborted && requestId === requestSeqRef.current) {
          setLoading(false)
        }
      }
    }

    fetchPlayers()
    return () => controller.abort()
  }, [page, limit, debouncedSearchText, position, team, sortBy, sortOrder, statsScope, reload])

  const totalPages = Math.ceil(total / limit)
  const fullName = (p) => `${p.firstName} ${p.lastName}`
  const clearFilters = () => {
    setPosition('')
    setTeam('')
    setPage(1)
  }
  const resetTo = (setter) => (e) => {
    setter(e.target.value)
    setPage(1)
  }

  const columns = [
    { key: 'firstName', label: 'Name', sortable: true, strong: true, render: fullName },
    { key: 'position', label: 'Pos' },
    { key: 'teamAbbr', label: 'Team' },
    { key: 'gamesPlayed', label: 'GP', numeric: true, sortable: true, render: (p) => p.gamesPlayed ?? 0 },
    { key: 'goals', label: 'G', numeric: true, sortable: true, render: (p) => p.goals ?? 0 },
    { key: 'assists', label: 'A', numeric: true, sortable: true, render: (p) => p.assists ?? 0 },
    { key: 'points', label: 'PTS', numeric: true, sortable: true, strong: true, render: (p) => p.points ?? 0 },
    ...(statsScope === 'season'
      ? [{ key: PACE, label: 'PTS pace', numeric: true, sortable: true, render: (p) => <PaceChip value={p[PACE]} /> }]
      : []),
  ]
  const rows = players.map((p) => ({ ...p, id: playerId(p) }))

  const handleSortChange = ({ key, dir }) => {
    setSortBy(key)
    setSortOrder(dir)
    setPage(1)
  }

  return (
    <PageShell active="players">
      <h1 className="text-heading-1 text-ink">Players</h1>
      <p className="mt-1 text-caption text-ink-muted">
        {statsScope === 'career' ? 'Career' : 'Season'} stats from the NHL API
        {team ? `, ${team}` : ''}
      </p>

      <div className="mt-6 flex flex-col gap-3">
        <SearchInput
          placeholder="Search players"
          value={searchText}
          onChange={(e) => {
            setSearchText(e.target.value)
            setPage(1)
          }}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select
            label="Stats"
            value={statsScope}
            onChange={(e) => {
              if (e.target.value === 'career' && sortBy === PACE) setSortBy('points')
              resetTo(setStatsScope)(e)
            }}
            options={SCOPE_OPTIONS}
          />
          <Select label="Position" value={position} onChange={resetTo(setPosition)} options={POSITIONS} />
          <Select
            label="Team"
            value={team}
            onChange={resetTo(setTeam)}
            options={[{ value: '', label: 'All Teams' }, ...teams.map((t) => ({ value: t, label: t }))]}
          />
          <Select
            label="Sort by"
            value={sortBy}
            onChange={resetTo(setSortBy)}
            options={statsScope === 'season' ? [...SORT_OPTIONS, PACE_OPTION] : SORT_OPTIONS}
          />
          <div className="flex flex-col justify-end">
            <Button
              variant="secondary"
              onClick={() => {
                setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))
                setPage(1)
              }}
              title={sortOrder === 'desc' ? 'Descending' : 'Ascending'}
            >
              {sortOrder === 'desc' ? '↓ Descending' : '↑ Ascending'}
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-caption text-ink-muted tabular-nums">
          {loading && players.length > 0 ? 'Updating…' : `${total} players`}
        </p>
        <SegmentedControl label="View" options={VIEW_OPTIONS} value={viewMode} onChange={setViewMode} />
      </div>

      {error ? (
        <ErrorState onRetry={() => setReload((n) => n + 1)} />
      ) : loading && players.length === 0 ? (
        <Loading />
      ) : !loading && players.length === 0 ? (
        debouncedSearchText ? (
          <EmptyState state="thinking" title="No one by that name in my notebook">
            Check the spelling of “{debouncedSearchText}”.
          </EmptyState>
        ) : (
          <EmptyState
            state="waiting"
            title="Nothing here yet"
            action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
          >
            No players match these filters. I'm watching.
          </EmptyState>
        )
      ) : viewMode === 'grid' ? (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
          {players.map((player) => (
            <PlayerCard
              key={playerId(player)}
              name={fullName(player)}
              position={player.position}
              team={player.teamAbbr}
              teamLogo={player.teamAbbr ? getTeamLogoUrl(player.teamAbbr, theme) : undefined}
              headshot={player.headshot}
              href={`/players/${playerId(player)}`}
              note={sortBy === PACE ? <PaceChip value={player[PACE]} /> : null}
              stats={[
                { label: 'GP', value: player.gamesPlayed },
                { label: 'G', value: player.goals },
                { label: 'A', value: player.assists },
                { label: 'PTS', value: player.points },
              ]}
            />
          ))}
        </div>
      ) : viewMode === 'bubble' ? (
        <Suspense fallback={<Loading />}>
          <BubbleView players={players} />
        </Suspense>
      ) : (
        <DataTable
          className="mt-4"
          columns={columns}
          rows={rows}
          rank
          rankStart={(page - 1) * limit + 1}
          sort={{ key: sortBy, dir: sortOrder }}
          onSortChange={handleSortChange}
          onRowClick={(row) => navigate(`/players/${row.id}`)}
        />
      )}

      {total > limit && (
        <div className="mt-8 flex items-center justify-center gap-4">
          <Button variant="secondary" disabled={page === 1 || loading} onClick={() => setPage((p) => p - 1)}>
            Prev
          </Button>
          <span className="text-caption text-ink-muted tabular-nums">
            Page {page} of {totalPages}
          </span>
          <Button variant="secondary" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}
    </PageShell>
  )
}
