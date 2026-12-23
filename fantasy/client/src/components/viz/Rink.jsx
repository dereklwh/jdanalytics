import { memo, useId, useMemo, useState } from 'react'
import { shortDate } from '../../utils/format'
import { BOARDS, CREASE, GOAL_LINE_HALF, VIEW, ZONES, fromSvg, heatGrid, near, toSvg, zoneOf, zoneStats } from './rinkGeometry'

const VIEW_BOX = `${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`
const REACH_FT = 3.5 // shots read out around a spot
const HEAT_REACH_FT = 9
const STEP_FT = 4
const HOME = toSvg(74, 0)
const STEPS = { ArrowLeft: [-STEP_FT, 0], ArrowRight: [STEP_FT, 0], ArrowUp: [0, -STEP_FT], ArrowDown: [0, STEP_FT] }
const STRENGTH = { pp: 'power play', sh: 'short-handed' }

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const xgOf = (shots) => shots.reduce((t, s) => t + (s.xg ?? 0), 0)
const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

// Attacking half of a rink, net at the top, always dark. Reads out whatever is under the
// pointer, a tap or the arrow keys. `heatMax` puts several rinks on one heat scale.
export default function Rink({ shots = [], mode = 'shots', density = null, playerHours = null, heatMax, label = 'Shot map' }) {
  const [at, setAt] = useState(null)
  const grid = useMemo(() => {
    if (mode !== 'heat') return null
    const own = heatGrid(shots, density, playerHours)
    return heatMax ? { ...own, reach: heatMax } : own
  }, [mode, shots, density, playerHours, heatMax])
  const zones = useMemo(() => (mode === 'zones' ? zoneStats(shots) : null), [mode, shots])
  const goals = useMemo(() => shots.filter((s) => s.result === 'goal').length, [shots])
  const unseen = useMemo(() => (mode === 'zones' ? 0 : shots.filter((s) => s.x < 0).length), [mode, shots])

  const text = at ? readout({ at, mode, shots, grid, zones }) : ''
  const place = (sx, sy) => setAt([clamp(sx, -42.5, 42.5), clamp(sy, 0, 100)])
  const pointAt = (e) => {
    const matrix = e.currentTarget.getScreenCTM()
    if (!matrix) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    place(p.x, p.y)
  }
  const onKeyDown = (e) => {
    if (e.key === 'Escape') return setAt(null)
    const step = STEPS[e.key]
    if (!step) return undefined
    e.preventDefault()
    const [sx, sy] = at ?? HOME
    return place(sx + step[0], sy + step[1])
  }

  return (
    <figure data-theme="dark" className="m-0 min-w-0 bg-bg text-ink">
      <div className="relative mx-auto w-full max-w-[560px]" style={{ aspectRatio: `${VIEW.width} / ${VIEW.height}` }}>
        <Drawing shots={shots} mode={mode} grid={grid} zones={zones} />
        {/* A separate layer, so moving the pointer never redraws the shots. */}
        <svg
          viewBox={VIEW_BOX}
          role="application"
          aria-label={`${label}. ${count(shots.length, 'attempt')}, ${count(goals, 'goal')}. Use the arrow keys to read a spot.`}
          tabIndex={0}
          onPointerMove={pointAt}
          onPointerDown={pointAt}
          // Lifting a finger counts as leaving; keep a tapped spot open.
          onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}
          onKeyDown={onKeyDown}
          onFocus={(e) => e.currentTarget.matches(':focus-visible') && setAt(HOME)}
          onBlur={() => setAt(null)}
          className="absolute inset-0 size-full cursor-crosshair rounded-lg [&:focus:not(:focus-visible)]:outline-none"
        >
          {at && mode !== 'zones' && (
            <circle
              cx={at[0]}
              cy={at[1]}
              r={mode === 'heat' ? HEAT_REACH_FT : REACH_FT}
              fill="var(--ink)"
              fillOpacity="0.08"
              stroke="var(--ink)"
              strokeWidth="0.3"
            />
          )}
          {at && mode === 'zones' && <ZoneOutline zone={zoneOf(...fromSvg(...at))} />}
        </svg>
        {at && <Readout at={at} lines={text} />}
      </div>
      <p aria-live="polite" className="sr-only">{text}</p>
      <figcaption className="mx-auto mt-2 flex max-w-[560px] flex-wrap items-center justify-between gap-x-5 gap-y-1 text-caption text-ink-muted">
        <Key mode={mode} grid={grid} />
        <span>Tap or point to read a spot.</span>
      </figcaption>
      {unseen > 0 && (
        <p className="mx-auto max-w-[560px] text-caption text-ink-muted">
          {count(unseen, 'attempt')} from behind the centre line not drawn.
        </p>
      )}
      {zones && <ZoneTable zones={zones} />}
    </figure>
  )
}

const shotsAround = (shots, x, y) => shots.filter((s) => Math.hypot(s.x - x, s.y - y) <= REACH_FT)

function describe(s) {
  const result = { goal: 'Goal', save: 'Saved', miss: 'Missed', block: 'Blocked' }[s.result] ?? s.result
  const parts = [
    s.type ? `${result}, ${s.type} shot` : result,
    `${Math.round(Math.hypot(89 - s.x, s.y))} ft out`,
    s.xg == null ? null : `${s.xg.toFixed(2)} xG`,
  ]
  const context = [
    STRENGTH[s.strength],
    s.rebound && 'rebound',
    s.rush && 'off the rush',
    s.empty_net && 'empty net',
  ].filter(Boolean)
  const when = s.date ? `${shortDate(s.date)}${s.opponent ? ` vs ${s.opponent}` : ''}` : null
  return [parts.filter(Boolean).join(', '), context.join(', '), when].filter(Boolean)
}

// The lines of the readout for one spot: the first is the headline.
function readout({ at, mode, shots, grid, zones }) {
  const [x, y] = fromSvg(...at)
  if (mode === 'zones') {
    const id = zoneOf(x, y).id
    const zone = zones.find((z) => z.id === id)
    const share = zone.share == null ? '' : `, ${Math.round(zone.share * 100)}% of attempts`
    return [zone.label, `${count(zone.shots, 'attempt')}, ${count(zone.goals, 'goal')}${share}`].join('\n')
  }
  if (mode === 'heat') {
    const mine = near(grid.mine, x, y, HEAT_REACH_FT)
    if (!grid.compare) return mine ? `${count(Math.round(mine), 'shot')} around here` : 'No shots around here'
    if (x < 25) return 'League heat covers the attacking zone only'
    const league = near(grid.league, x, y, HEAT_REACH_FT)
    return [`${mine.toFixed(2)} attempts per 60 around here`, `League ${league.toFixed(2)}`].join('\n')
  }
  const here = shotsAround(shots, x, y)
  if (!here.length) return 'No shots here'
  if (here.length === 1) return describe(here[0]).join('\n')
  const scored = here.filter((s) => s.result === 'goal').length
  return [`${here.length} shots here`, `${count(scored, 'goal')} from ${xgOf(here).toFixed(2)} xG`].join('\n')
}

// Sits beside the spot it describes: below when there's no room above, and slid inward at the sides.
function Readout({ at: [sx, sy], lines }) {
  const below = sy < 22
  const across = (sx - VIEW.x) / VIEW.width
  const [head, ...rest] = lines.split('\n')
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 w-max max-w-[220px] rounded-md bg-ink px-2.5 py-1.5 text-caption text-bg shadow-md"
      style={{
        left: `${across * 100}%`,
        top: `${((sy + (below ? 5 : -5) - VIEW.y) / VIEW.height) * 100}%`,
        transform: `translate(${-across * 100}%, ${below ? '0' : '-100%'})`,
      }}
    >
      <p className="font-semibold">{head}</p>
      {rest.map((line) => <p key={line}>{line}</p>)}
    </div>
  )
}

const Drawing = memo(function Drawing({ shots, mode, grid, zones }) {
  const clip = useId()
  return (
    <svg viewBox={VIEW_BOX} aria-hidden="true" className="absolute inset-0 size-full">
      <clipPath id={clip}>
        <path d={BOARDS} />
      </clipPath>
      <path d={BOARDS} fill="var(--surface)" />
      <g clipPath={`url(#${clip})`}>
        {mode === 'heat' && <Heat grid={grid} />}
        {mode === 'zones' && <ZoneShades zones={zones} />}
      </g>
      <Markings />
      {mode === 'shots' && <Shots shots={shots} />}
      {mode === 'zones' && <ZoneLabels zones={zones} />}
    </svg>
  )
})

function Markings() {
  const hash = []
  for (const cx of [-22, 22]) {
    for (const dy of [-2.875, 2.875]) {
      hash.push(`M${cx - 16.7} ${31 + dy}h2`, `M${cx + 14.7} ${31 + dy}h2`)
    }
  }
  return (
    <g fill="none" stroke="var(--border-control)" strokeWidth="0.3">
      <path d={BOARDS} strokeWidth="0.6" />
      {/* Goal line, trapezoid, blue line, centre line and circle. */}
      <path d={`M${-GOAL_LINE_HALF} 11H${GOAL_LINE_HALF}`} />
      <path d="M-11 11L-14 0M11 11L14 0" />
      <path d="M-42.5 75H42.5" strokeWidth="1" />
      <path d="M-42.5 100H42.5" strokeWidth="1" />
      <path d="M-15 100A15 15 0 0 1 15 100" />
      <circle cx="-22" cy="31" r="15" />
      <circle cx="22" cy="31" r="15" />
      <path d={hash.join('')} />
      {[[-22, 31], [22, 31], [-22, 80], [22, 80]].map(([cx, cy]) => (
        <circle key={`${cx},${cy}`} cx={cx} cy={cy} r="1" fill="var(--border-control)" stroke="none" />
      ))}
      <path d={CREASE} fill="var(--data-1)" fillOpacity="0.18" />
      <rect x="-3" y="7.67" width="6" height="3.33" rx="0.8" stroke="var(--ink-muted)" />
    </g>
  )
}

const ring = (sx, sy, r) => `M${(sx - r).toFixed(2)} ${sy.toFixed(2)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`

// One path per result keeps thousands of shots cheap. Area grows with xG.
function Shots({ shots }) {
  // Crowded maps (a goalie's season) get smaller marks so the spots stay readable.
  const scale = clamp(Math.sqrt(350 / Math.max(shots.length, 1)), 0.45, 1)
  const paths = { goal: '', save: '', miss: '', block: '' }
  for (const s of shots) {
    if (s.x < 0) continue
    const [sx, sy] = toSvg(s.x, s.y)
    if (s.result === 'block') {
      const h = 0.7 * scale
      paths.block += `M${(sx - h).toFixed(2)} ${(sy - h).toFixed(2)}l${2 * h} ${2 * h}m0 ${-2 * h}l${-2 * h} ${2 * h}`
    } else {
      const r = (0.55 + 2.4 * Math.sqrt(s.xg ?? 0.03)) * scale
      // Goals keep a readable size on a crowded phone map.
      paths[s.result] += ring(sx, sy, Number((s.result === 'goal' ? Math.max(r, 1) : r).toFixed(2)))
    }
  }
  return (
    <g>
      <path d={paths.block} stroke="var(--ink-subtle)" strokeWidth="0.3" fill="none" />
      <path d={paths.miss} stroke="var(--ink-muted)" strokeOpacity="0.55" strokeWidth="0.25" fill="none" />
      <path d={paths.save} stroke="var(--ink)" strokeOpacity="0.75" strokeWidth="0.3" fill="var(--ink)" fillOpacity="0.14" />
      <path d={paths.goal} fill="var(--volt)" stroke="var(--surface)" strokeWidth="0.3" />
    </g>
  )
}

function Heat({ grid }) {
  const blur = useId()
  const half = grid.size / 2
  return (
    <>
      <filter id={blur} x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="1.8" />
      </filter>
      <g filter={`url(#${blur})`}>
        {grid.cells.map(({ x, y, value }) => {
          const [sx, sy] = toSvg(x, y)
          const color = !grid.compare ? 'var(--data-3)' : value > 0 ? 'var(--data-1)' : 'var(--data-2)'
          return (
            <rect
              key={`${x},${y}`}
              x={sx - half}
              y={sy - half}
              width={grid.size}
              height={grid.size}
              fill={color}
              fillOpacity={0.9 * (Math.abs(value) / grid.reach) ** 0.7}
            />
          )
        })}
      </g>
    </>
  )
}

function zoneRect({ box: [x0, x1, y0, y1] }) {
  return { x: -y1, y: 100 - x1, width: y1 - y0, height: x1 - x0 }
}

function ZoneShades({ zones }) {
  const most = Math.max(...zones.map((z) => z.shots), 1)
  return zones.map((z) => (
    <rect key={z.id} {...zoneRect(z)} fill="var(--ink)" fillOpacity={0.2 * (z.shots / most)} stroke="var(--ink-subtle)" strokeWidth="0.25" strokeDasharray="1 1" />
  ))
}

function ZoneOutline({ zone }) {
  return <rect {...zoneRect(ZONES.find((z) => z.id === zone.id))} fill="var(--ink)" fillOpacity="0.06" stroke="var(--ink)" strokeWidth="0.5" />
}

function ZoneLabels({ zones }) {
  return (
    <g
      textAnchor="middle"
      fill="var(--ink)"
      stroke="var(--surface)"
      strokeWidth="0.7"
      paintOrder="stroke"
      className="font-display tabular-nums"
    >
      {zones.map((z) => {
        const [sx, sy] = toSvg(...z.at)
        const tally = `${z.shots} · ${z.goals} G`
        if (z.small) {
          return <text key={z.id} x={sx} y={sy + 1} fontSize="3" fontWeight="600">{tally}</text>
        }
        return (
          <g key={z.id}>
            <text x={sx} y={sy} fontSize="4.6" fontWeight="800">{z.share == null ? '-' : `${Math.round(z.share * 100)}%`}</text>
            <text x={sx} y={sy + 4} fontSize="3" fontWeight="600">{tally}</text>
          </g>
        )
      })}
    </g>
  )
}

function ZoneTable({ zones }) {
  return (
    <table className="mx-auto mt-3 w-full max-w-[560px] text-right text-table tabular-nums">
      <caption className="sr-only">Attempts, goals and share by zone</caption>
      <thead className="text-caption text-ink-muted">
        <tr>
          <th scope="col" className="py-1 text-left font-semibold">Zone</th>
          <th scope="col" className="py-1 font-semibold">Attempts</th>
          <th scope="col" className="py-1 font-semibold">Goals</th>
          <th scope="col" className="py-1 font-semibold">Share</th>
        </tr>
      </thead>
      <tbody>
        {zones.map((z) => (
          <tr key={z.id} className="border-t border-border">
            <th scope="row" className="py-1 text-left font-normal text-ink-muted">{z.label}</th>
            <td>{z.shots}</td>
            <td>{z.goals}</td>
            <td>{z.share == null ? '-' : `${Math.round(z.share * 100)}%`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Key({ mode, grid }) {
  if (mode === 'zones') return <span>Share of attempts, with attempts and goals.</span>
  if (mode === 'heat') {
    if (!grid.compare) return <span className="flex items-center gap-2">Fewer <Ramp to="var(--data-3)" /> More shots</span>
    return (
      <span className="flex flex-wrap items-center gap-x-2">
        Below league <Ramp from="var(--data-2)" mid="transparent" to="var(--data-1)" /> Above
        <span>(full colour: {grid.reach.toFixed(2)} attempts per 60 in a {grid.size} ft square)</span>
      </span>
    )
  }
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <Mark><circle cx="6" cy="6" r="5" fill="var(--volt)" /></Mark>
      <Mark label="Save"><circle cx="6" cy="6" r="4.5" fill="var(--ink)" fillOpacity="0.14" stroke="var(--ink)" strokeWidth="1.5" /></Mark>
      <Mark label="Miss"><circle cx="6" cy="6" r="4.5" fill="none" stroke="var(--ink-muted)" strokeOpacity="0.7" strokeWidth="1" /></Mark>
      <Mark label="Blocked"><path d="M3 3l6 6m0-6L3 9" stroke="var(--ink-subtle)" strokeWidth="1.5" /></Mark>
      <span>Bigger = higher xG</span>
    </span>
  )
}

function Mark({ label = 'Goal', children }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="12" height="12" aria-hidden="true">{children}</svg>
      {label}
    </span>
  )
}

function Ramp({ from = 'var(--surface)', mid, to }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2 w-20 rounded-full border border-border"
      style={{ background: `linear-gradient(to right, ${[from, mid, to].filter(Boolean).join(', ')})` }}
    />
  )
}
