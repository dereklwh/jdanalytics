import { clock, formatMetric } from '../../utils/format'

export const GROUPS = [
  { value: 'S', label: 'Skaters' },
  { value: 'F', label: 'Forwards' },
  { value: 'D', label: 'Defence' },
  { value: 'G', label: 'Goalies' },
]

export const POSITIONS = [
  { value: '', label: 'All' },
  { value: 'C', label: 'Centre' },
  { value: 'L', label: 'Left wing' },
  { value: 'R', label: 'Right wing' },
  { value: 'D', label: 'Defence' },
]

export const MIN_GAMES = [0, 5, 10, 20, 30, 40, 50, 60]

const SHORT = {
  points_60: 'P/60', goals_60: 'G/60', primary_points_60: 'P1/60', assists_60: 'A/60', pp_points_gp: 'PPP/GP',
  xg_60: 'xG/60', gax: 'GAx', shots_60: 'SOG/60', attempts_60: 'Att/60', hd_60: 'HD/60', xg_per_shot: 'xG/shot',
  max_speed: 'Top speed', bursts_60: 'Bursts/60', top_shot_speed: 'Hardest shot', distance_60: 'Miles/60',
  oz_time: 'OZ time', dz_time: 'DZ time', oz_starts: 'OZ starts',
  gsax: 'GSAx', gsax_60: 'GSAx/60', save_pct: 'SV%', hd_save_pct: 'HD SV%', md_save_pct: 'MD SV%',
  ld_save_pct: 'LD SV%', quality_start_pct: 'QS%', shots_faced_60: 'SF/60', xga_60: 'xGA/60',
}

export const shortLabel = (meta) => meta.short ?? SHORT[meta.id] ?? meta.label

const counting = (id, short, label, description, format = 'int') => ({
  id, short, label, description, format, counting: true,
})

const GP = counting('games_played', 'GP', 'Games played', 'Games played this season.')
const TOI = counting('toi_gp', 'TOI/GP', 'Ice time per game', 'Average time on the ice each game.', 'clock')
export const SKATER_COUNTS = [
  GP,
  counting('goals', 'G', 'Goals', 'Goals this season.'),
  counting('assists', 'A', 'Assists', 'Assists this season.'),
  counting('points', 'PTS', 'Points', 'Goals plus assists this season.'),
  TOI,
]
export const GOALIE_COUNTS = [GP, TOI]

export function valueOf(player, id) {
  if (id === 'toi_gp') return player.games_played ? player.toi_seconds / player.games_played : null
  if (id === 'games_played' || id === 'goals' || id === 'assists' || id === 'points') return player[id] ?? null
  return player.values?.[id] ?? null
}

export const formatValue = (value, meta) => (meta.format === 'clock' ? clock(value) : formatMetric(value, meta.format))

// Metrics nobody has a value for, such as tracking numbers that haven't been collected.
export const untrackedIds = (players, metrics) => new Set(
  metrics.filter((m) => players.every((p) => valueOf(p, m.id) == null)).map((m) => m.id))

export const toOption = (meta, untracked) => (
  { value: meta.id, label: untracked.has(meta.id) ? `${meta.label} (no data yet)` : meta.label })

export const initialled = (name) => String(name).replace(/^(\p{L})\S*\s+/u, '$1.\u00a0')

const fold = (text) => String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

// Every word of the query appears somewhere in the name, ignoring case, accents and word order.
export function nameMatches(query, name) {
  const full = fold(name)
  return fold(query).split(/\s+/).every((word) => full.includes(word))
}

export function filterPlayers(players, { q, team, position, minGp }) {
  return players.filter((p) =>
    (!team || p.team === team)
    && (!position || p.position === position)
    && (p.games_played ?? 0) >= minGp
    && (!q || nameMatches(q, p.name)))
}

// Missing values go last. On a rate metric, players under the sample floor rank below everyone else.
export function sortPlayers(players, meta, dir) {
  const sign = dir === 'asc' ? 1 : -1
  return players
    .map((p) => ({ p, value: valueOf(p, meta.id), early: !meta.counting && !p.qualified }))
    .sort((a, b) =>
      (a.value == null) - (b.value == null)
      || a.early - b.early
      || (a.value == null ? 0 : sign * (a.value - b.value))
      || String(a.p.name).localeCompare(String(b.p.name)))
    .map((row) => row.p)
}
