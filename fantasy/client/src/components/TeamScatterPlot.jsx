import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTheme } from '../theme/ThemeProvider'
import { useWidth } from '../hooks/useWidth'
import { domain, niceTicks } from '../features/discover/plotMath'
import { spreadBubbles } from '../utils/spreadBubbles'
import { getTeamColors, chartTeamColor, getTeamLogoUrl, teamAbbrFromName } from '../utils/teamColors'

const PAD = { top: 26, right: 12, bottom: 40, left: 42 }

const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length

export default function TeamScatterPlot({ standings = [], onSelect }) {
  const { resolved } = useTheme()
  const [ref, width] = useWidth()
  const [activeId, setActiveId] = useState(null)
  const [press, setPress] = useState({ type: 'mouse', repeat: false })
  const height = Math.round(Math.min(520, Math.max(340, width * 0.55)))

  const teams = useMemo(
    () => standings.flatMap((t) => {
      const abbr = t.team_abbrev || teamAbbrFromName(t.team_full_name)
      const gf = num(t.goals_for_per_game)
      const ga = num(t.goals_against_per_game)
      if (!abbr || gf == null || ga == null) return []
      return [{ abbr, name: t.team_full_name, gf, ga, points: num(t.points) }]
    }),
    [standings],
  )

  const chart = useMemo(() => {
    if (!teams.length) return null
    const dx = domain(teams.map((t) => t.gf))
    const dy = domain(teams.map((t) => t.ga))
    const points = teams.map((t) => t.points ?? 0)
    const [low, high] = [Math.min(...points), Math.max(...points)]
    const bounds = { left: PAD.left, right: width - PAD.right, top: PAD.top, bottom: height - PAD.bottom }
    const px = (v) => bounds.left + ((v - dx[0]) / (dx[1] - dx[0])) * (bounds.right - bounds.left)
    // Fewer goals against sits higher, so better is up and to the right.
    const py = (v) => bounds.top + ((v - dy[0]) / (dy[1] - dy[0])) * (bounds.bottom - bounds.top)
    const base = width < 500 ? 8 : 11
    const radius = (v) => base + (high > low ? (v - low) / (high - low) : 0.5) * base
    const laid = spreadBubbles(teams.map((t) => ({ ...t, x: px(t.gf), y: py(t.ga), r: radius(t.points ?? 0) })), bounds)
    return { bounds, dx, dy, px, py, laid, avgX: px(mean(teams.map((t) => t.gf))), avgY: py(mean(teams.map((t) => t.ga))) }
  }, [teams, width, height])

  if (!chart) return <p ref={ref} className="text-body text-ink-muted">No goal totals yet.</p>

  const { bounds, laid } = chart
  const active = laid.find((t) => t.abbr === activeId)

  return (
    <div ref={ref} className="min-w-0">
      <svg width={width} height={height} role="group" aria-label="Goals for against goals against, by team" className="block max-w-full select-none">
        {niceTicks(...chart.dx).map((t) => (
          <g key={t}>
            <line x1={chart.px(t)} x2={chart.px(t)} y1={bounds.top} y2={bounds.bottom} stroke="var(--border)" />
            <text x={chart.px(t)} y={bounds.bottom + 15} textAnchor="middle" fontSize="11" fill="var(--ink-muted)">{t.toFixed(1)}</text>
          </g>
        ))}
        {niceTicks(...chart.dy).map((t) => (
          <g key={t}>
            <line x1={bounds.left} x2={bounds.right} y1={chart.py(t)} y2={chart.py(t)} stroke="var(--border)" />
            <text x={bounds.left - 7} y={chart.py(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-muted)">{t.toFixed(1)}</text>
          </g>
        ))}
        <g stroke="var(--ink-muted)" strokeDasharray="5 4">
          <line x1={chart.avgX} x2={chart.avgX} y1={bounds.top} y2={bounds.bottom} />
          <line x1={bounds.left} x2={bounds.right} y1={chart.avgY} y2={chart.avgY} />
        </g>
        <text x={0} y={14} fontSize="12" fontWeight="600" fill="var(--ink)">Goals against per game (reversed)</text>
        <text x={(bounds.left + bounds.right) / 2} y={height - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ink)">
          Goals for per game
        </text>
        <text x={bounds.right} y={14} textAnchor="end" fontSize="11" fontWeight="700" fill="var(--ink)">Better ↗</text>

        {laid.map((t) => {
          const color = chartTeamColor(getTeamColors(t.abbr), resolved)
          const size = t.r * 1.45
          return (
            <g
              key={t.abbr}
              role="link"
              tabIndex={0}
              aria-label={`${t.name}: ${t.gf.toFixed(2)} goals for and ${t.ga.toFixed(2)} against per game, ${t.points ?? '-'} points`}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setActiveId(t.abbr)}
              onPointerDown={(e) => {
                setPress({ type: e.pointerType, repeat: activeId === t.abbr })
                setActiveId(t.abbr)
              }}
              // A finger reads first and opens on the second tap.
              onClick={() => (press.type === 'mouse' || press.repeat) && onSelect?.(t.abbr)}
              onFocus={() => setActiveId(t.abbr)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect?.(t.abbr))}
              className="team-bubble cursor-pointer outline-none"
            >
              <circle cx={t.x} cy={t.y} r={t.r} fill={color} fillOpacity="0.16" stroke={color} strokeWidth="2" />
              <image href={getTeamLogoUrl(t.abbr, resolved)} x={t.x - size / 2} y={t.y - size / 2} width={size} height={size} />
            </g>
          )
        })}
      </svg>
      <p aria-live="polite" className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 border-y border-border py-2 text-label text-ink-muted tabular-nums">
        {active ? (
          <>
            <Link to={`/teams/${active.abbr}`} className="font-semibold text-link hover:underline">{active.name}</Link>
            <span>{active.gf.toFixed(2)} goals for</span>
            <span>{active.ga.toFixed(2)} against</span>
            <span>{active.points ?? '-'} points</span>
          </>
        ) : (
          'Point at, tap or tab to a team to read it.'
        )}
      </p>
    </div>
  )
}
