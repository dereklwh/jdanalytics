import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router-dom'
import { Button, EmptyState, Loading, SearchInput, SegmentedControl, Select } from '../../components/ui'
import { useApi } from '../../hooks/useApi'
import { seasonLabel } from '../../utils/format'
import ApiError from './ApiError'
import Glossary from './Glossary'
import LeaderTable from './LeaderTable'
import PlayerPlot from './PlayerPlot'
import SeasonSwitch from './SeasonSwitch'
import { useSeasons } from './useSeasons'
import {
  GOALIE_COUNTS, GROUPS, MIN_GAMES, POSITIONS, SKATER_COUNTS, filterPlayers, sortPlayers, toOption, untrackedIds,
} from './leaders'
import { useUrlState } from '../../hooks/useUrlState'

const VIEWS = [{ value: 'table', label: 'Table' }, { value: 'plot', label: 'Plot' }]
const DEFAULT_SORT = { skater: 'points', goalie: 'gsax' }
const DEFAULT_AXES = { skater: { x: 'xg_60', y: 'goals_60' }, goalie: { x: 'xga_60', y: 'gsax_60' } }
// A new group or filter starts again at the first page.
const RESET = { page: '' }
// Goalies and defence have one position each, so there is nothing to choose.
const hasPositions = (group) => group === 'S' || group === 'F'

export default function Leaderboard() {
  const { params, patch: setParams } = useUrlState()
  const chosen = GROUPS.some((g) => g.value === params.get('group')) ? params.get('group') : null
  const view = params.get('view') === 'plot' ? 'plot' : 'table'
  const q = params.get('q') ?? ''
  const team = (params.get('team') ?? '').toUpperCase()
  const pos = params.get('pos') ?? ''
  const minGp = Number(params.get('min')) || 0

  const base = chosen ?? 'S'
  const across = base === 'G' ? 'S' : 'G'
  const metricsApi = useApi('/metrics')
  const { season, latest, choose, suffix } = useSeasons()
  const roster = (g) => `/leaders?group=${g}${season ? `&season=${season}` : ''}`
  const baseApi = useApi(roster(base))
  // A search could be for anyone, so it reads the other kind of player too.
  const acrossApi = useApi(q ? roster(across) : null)
  // A response still on screen while the next loads belongs to the old season, so it doesn't count.
  const current = (api, g) => (!api.loading && api.data?.group === g ? api.data : null)
  const found = (api, g) => (q && current(api, g)
    ? filterPlayers(api.data.players, { q, team, position: hasPositions(g) ? pos : '', minGp })
    : null)
  const here = found(baseApi, base)
  const there = found(acrossApi, across)
  // With no group picked, a goalie's name leads to the goalies and leaves the URL alone.
  const unmatched = !chosen && !pos && here?.length === 0
  const redirected = unmatched && there?.length > 0
  const group = redirected ? across : base
  const leaders = redirected ? acrossApi : baseApi
  const data = current(leaders, group)
  const kind = group === 'G' ? 'goalie' : 'skater'
  const position = hasPositions(group) ? pos : ''
  const otherKind = kind === 'goalie' ? 'skater' : 'goalie'
  const elsewhere = redirected ? 0 : there?.length ?? 0

  // The box keeps its own text. Typing replaces the URL, so only Back or a link overwrites it.
  const { key: visit } = useLocation()
  const how = useNavigationType()
  const [text, setText] = useState(q)
  const [seen, setSeen] = useState(visit)
  if (visit !== seen) {
    setSeen(visit)
    if (how !== 'REPLACE') setText(q)
  }
  const search = (value) => {
    setText(value)
    setParams({ q: value, ...RESET })
  }

  const counts = kind === 'goalie' ? GOALIE_COUNTS : SKATER_COUNTS
  const metrics = metricsApi.data?.[kind]
  const options = useMemo(() => [...counts, ...(metrics ?? [])], [counts, metrics])
  const untracked = useMemo(() => untrackedIds(data?.players ?? [], metrics ?? []), [data, metrics])
  const find = (id, fallback) => options.find((m) => m.id === id) ?? options.find((m) => m.id === fallback) ?? options[0]

  const wanted = params.get('sort')
  const sortMeta = find(wanted, DEFAULT_SORT[kind])
  // A sort belonging to the other kind of player is ignored, direction and all.
  const foreign = wanted != null && sortMeta.id !== wanted
  const dir = !foreign && ['asc', 'desc'].includes(params.get('dir'))
    ? params.get('dir')
    : sortMeta.lower_is_better ? 'asc' : 'desc'
  const statGroups = [...new Set((metrics ?? []).map((m) => m.group))]
  const tab = statGroups.includes(params.get('stats')) ? params.get('stats') : sortMeta.group ?? statGroups[0]
  // Goalies have few enough numbers to show at once. A sort from another tab stays visible.
  const columns = kind === 'goalie'
    ? metrics ?? []
    : [
      ...(metrics && !sortMeta.counting && sortMeta.group !== tab ? [sortMeta] : []),
      ...(metrics ?? []).filter((m) => m.group === tab),
    ]

  const missing = columns.filter((m) => untracked.has(m.id))

  const filtered = useMemo(
    () => filterPlayers(data?.players ?? [], { q: view === 'plot' ? '' : q, team, position, minGp }),
    [data, view, q, team, position, minGp],
  )
  const sorted = useMemo(() => sortPlayers(filtered, sortMeta, dir), [filtered, sortMeta, dir])

  // The plot leaves out tiny samples, which would otherwise set the scale.
  const pool = useMemo(() => {
    const all = data?.players ?? []
    const qualified = all.filter((p) => p.qualified)
    return qualified.length ? qualified : all
  }, [data])
  const plotted = useMemo(() => {
    const allowed = new Set(pool)
    return filtered.filter((p) => allowed.has(p))
  }, [filtered, pool])

  const teams = useMemo(
    () => [...new Set([...(data?.players ?? []).map((p) => p.team), team].filter(Boolean))].sort(),
    [data, team],
  )

  const sortBy = (id, nextDir) => {
    const next = find(id)
    setParams({ sort: id, dir: nextDir, stats: next.group ?? (metrics ? tab : ''), ...RESET })
  }
  // A search keeps the group explicit, so picking Skaters isn't undone by a goalie's name.
  const switchGroup = (next) => setParams(
    { group: next === 'S' && !q ? '' : next, sort: '', dir: '', stats: '', x: '', y: '', pos: '', ...RESET },
    { push: true },
  )
  const showOther = (
    <Button variant="secondary" size="sm" onClick={() => switchGroup(kind === 'goalie' ? 'S' : 'G')}>
      Show {otherKind}s
    </Button>
  )
  const others = `${elsewhere} ${otherKind}${elsewhere === 1 ? ' matches' : 's match'}`
  const clear = () => {
    setText('')
    setParams({ q: '', team: '', pos: '', min: '', ...RESET })
  }

  const failed = leaders.error ? leaders : metricsApi.error ? metricsApi : null

  let body
  if (failed) {
    body = <ApiError status={failed.status} onRetry={failed.retry} />
  } else if (!data || !metrics || (unmatched && acrossApi.loading)) {
    body = <Loading />
  } else if (!data.players.length) {
    body = season && season !== latest ? (
      <EmptyState state="waiting" title={`No numbers for ${seasonLabel(season)}`}>Pick another season.</EmptyState>
    ) : (
      <EmptyState state="hockey-stick" title="Season hasn't started">I'll be watching from the first faceoff.</EmptyState>
    )
  } else if (!(view === 'plot' ? plotted : filtered).length) {
    const button = <Button variant="secondary" onClick={clear}>Clear filters</Button>
    body = q && view === 'table' ? (
      <EmptyState state="thinking" title="No one by that name in my notebook" action={elsewhere ? showOther : button}>
        {elsewhere ? `But ${others} "${q}".` : `Check the spelling of "${q}", or widen the filters.`}
      </EmptyState>
    ) : (
      <EmptyState state="waiting" title="Nothing here yet" action={button}>
        No players match these filters.
      </EmptyState>
    )
  } else if (view === 'plot') {
    const axis = (key) => find(params.get(key), DEFAULT_AXES[kind][key])
    body = (
      <PlayerPlot
        players={plotted}
        pool={pool}
        query={q}
        suffix={suffix}
        options={options}
        untracked={untracked}
        x={axis('x')}
        y={axis('y')}
        onAxis={(patch) => setParams(patch)}
      />
    )
  } else {
    body = (
      <>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t-2 border-ink pt-3">
          {kind === 'skater' ? (
            <SegmentedControl
              label="Stats shown"
              accent={false}
              options={statGroups.map((g) => ({ value: g, label: g }))}
              value={tab}
              onChange={(stats) => setParams({ stats })}
            />
          ) : (
            <p className="text-caption text-ink-muted">All goaltending numbers</p>
          )}
          <div className="flex items-end gap-2">
            <Select
              label="Sort by"
              className="w-52"
              value={sortMeta.id}
              onChange={(e) => sortBy(e.target.value, find(e.target.value).lower_is_better ? 'asc' : 'desc')}
              options={options.map((m) => toOption(m, untracked))}
            />
            <Button variant="secondary" onClick={() => sortBy(sortMeta.id, dir === 'asc' ? 'desc' : 'asc')}>
              {dir === 'asc' ? '▲ Low to high' : '▼ High to low'}
            </Button>
          </div>
        </div>
        {missing.length > 0 && (
          <p className="mt-3 text-body text-ink">
            {missing.length === columns.length
              ? `${kind === 'skater' ? tab : 'These'} numbers aren't collected yet for this season, so they show a dash.`
              : `No data yet this season for ${missing.map((m) => m.label.toLowerCase()).join(', ')}, shown as a dash.`}
          </p>
        )}
        <LeaderTable
          players={sorted}
          counts={counts}
          metrics={columns}
          suffix={suffix}
          sort={{ key: sortMeta.id, dir }}
          onSort={({ key, dir: next }) => sortBy(key, next)}
          page={Number(params.get('page')) || 1}
          onPage={(page) => setParams({ page: page > 1 ? String(page) : '' })}
        />
        <p className="mt-3 max-w-2xl text-caption text-ink-muted">
          Shading ranks each player against others at the same position: blue above the middle, orange below, stronger
          the further out. "early" marks a sample too small to rank; those players sort after the rest on rate stats.
        </p>
        <Glossary metrics={columns} />
      </>
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-heading-1 text-ink">Players</h1>
          <p className="mt-1 text-caption text-ink-muted">
            {data ? `${seasonLabel(data.season_id)} ` : ''}NHL regular season.{' '}
            <Link to="/about/xg" className="text-link hover:underline">What is xG?</Link>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SeasonSwitch season={season} latest={latest} onChoose={choose} />
          <SegmentedControl
            label="View"
            options={VIEWS}
            value={view}
            onChange={(v) => setParams({ view: v === 'plot' ? v : '' }, { push: true })}
          />
        </div>
      </div>

      <div className="mt-4">
        <SegmentedControl label="Player group" accent={false} options={GROUPS} value={group} onChange={switchGroup} />
      </div>

      <div className="mt-3 grid grid-cols-6 gap-3 lg:grid-cols-12">
        <SearchInput
          className="col-span-6 self-end"
          placeholder="Search by name"
          value={text}
          onChange={(e) => search(e.target.value)}
        />
        <Select
          label="Team"
          className={hasPositions(group) ? 'col-span-2' : 'col-span-3'}
          value={team}
          onChange={(e) => setParams({ team: e.target.value, ...RESET })}
          options={[{ value: '', label: 'All' }, ...teams.map((t) => ({ value: t, label: t }))]}
        />
        {hasPositions(group) && (
          <Select
            label="Position"
            className="col-span-2"
            value={position}
            onChange={(e) => setParams({ pos: e.target.value, ...RESET })}
            options={group === 'F' ? POSITIONS.filter((p) => p.value !== 'D') : POSITIONS}
          />
        )}
        <Select
          label="Min. games"
          className={hasPositions(group) ? 'col-span-2' : 'col-span-3'}
          value={String(minGp)}
          onChange={(e) => setParams({ min: e.target.value === '0' ? '' : e.target.value, ...RESET })}
          options={MIN_GAMES.map((n) => ({ value: String(n), label: n ? `${n}+` : 'Any' }))}
        />
      </div>

      {elsewhere > 0 && (view === 'plot' || filtered.length > 0) && (
        <p className="mt-3 flex flex-wrap items-center gap-3 text-body text-ink">
          {others} "{q}" too.
          {showOther}
        </p>
      )}

      {body}
    </>
  )
}
