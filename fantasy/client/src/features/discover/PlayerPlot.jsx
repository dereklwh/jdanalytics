import { memo, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Avatar, EmptyState, Scout, Select } from '../../components/ui'
import Glossary from './Glossary'
import { formatValue, nameMatches, shortLabel, toOption, valueOf } from './leaders'
import { domain, niceTicks, placeLabels, spread } from './plotMath'
import { useWidth } from '../../hooks/useWidth'

const PAD = { top: 26, right: 14, bottom: 42, left: 52 }
const HIT = 28
const OUTLIERS = 5

const surname = (name) => String(name).split(' ').slice(1).join(' ') || String(name)
// Tick labels drop units so they stay short; the axis title carries them.
const tickText = (value, meta) => formatValue(value, meta).replace(' mph', '')

export default function PlayerPlot({ players, pool, query, suffix, options, untracked, x, y, onAxis }) {
  const navigate = useNavigate()
  const [ref, width] = useWidth()
  const [activeId, setActiveId] = useState(null)
  const [press, setPress] = useState({ type: 'mouse', repeat: false })
  const height = Math.round(Math.min(580, Math.max(400, width * 0.6)))
  const bounds = { left: PAD.left, right: width - PAD.right, top: PAD.top, bottom: height - PAD.bottom }

  const chart = useMemo(() => {
    const data = players
      .map((p) => ({ p, vx: valueOf(p, x.id), vy: valueOf(p, y.id) }))
      .filter((d) => d.vx != null && d.vy != null)
    if (!data.length) return null
    const average = (meta) => spread(pool.map((p) => valueOf(p, meta.id)).filter((v) => v != null))
    const ax = average(x)
    const ay = average(y)
    // +1 when more is better, -1 when less is, 0 when neither.
    const good = (meta) => (meta.neutral ? 0 : meta.lower_is_better ? -1 : 1)
    const scored = data.map((d) => {
      const zx = (d.vx - ax.mean) / ax.sd
      const zy = (d.vy - ay.mean) / ay.sd
      return { ...d, far: Math.hypot(zx, zy), better: zx * good(x) + zy * good(y) }
    })
    const judged = good(x) !== 0 || good(y) !== 0
    const pick = scored.reduce((top, d) => ((judged ? d.better > top.better : d.far > top.far) ? d : top))
    return { scored, ax, ay, pick, judged, dx: domain(data.map((d) => d.vx)), dy: domain(data.map((d) => d.vy)) }
  }, [players, pool, x, y])

  const laid = useMemo(() => {
    if (!chart) return null
    // Lower-is-better axes run backwards, so better is always up and to the right.
    const place = (v, [lo, hi], reverse, from, to) => from + ((reverse ? hi - v : v - lo) / (hi - lo)) * (to - from)
    const px = (v) => place(v, chart.dx, x.lower_is_better, PAD.left, width - PAD.right)
    const py = (v) => place(v, chart.dy, y.lower_is_better, height - PAD.bottom, PAD.top)
    const dots = chart.scored.map((d) => ({ ...d, x: px(d.vx), y: py(d.vy) }))
    const matches = query ? dots.filter((d) => nameMatches(query, d.p.name)) : []
    return { dots, px, py, matches }
  }, [chart, query, width, height, x, y])

  // The pickers stay put when there is nothing to draw, so there is always a way back.
  const pickers = (
    <div className="grid grid-cols-2 gap-3 sm:max-w-xl">
      {[['y', 'Up', y], ['x', 'Across', x]].map(([key, label, meta]) => (
        <Select
          key={key}
          label={label}
          value={meta.id}
          onChange={(e) => onAxis({ [key]: e.target.value })}
          options={options.map((o) => toOption(o, untracked))}
        />
      ))}
    </div>
  )

  if (!chart) {
    const gap = [y, x].find((m) => untracked.has(m.id))
    return (
      <div className="mt-3">
        {pickers}
        <EmptyState state={gap ? 'resting' : 'waiting'} title={gap ? 'Not tracked yet' : 'Nothing to plot yet'}>
          {gap
            ? `${gap.label} isn't collected yet for this season. Pick another number.`
            : 'No player has both of these numbers with these filters.'}
        </EmptyState>
      </div>
    )
  }

  const { dots, px, py, matches } = laid
  const pick = dots.find((d) => d.p.id === chart.pick.p.id)
  const active = dots.find((d) => d.p.id === activeId)
  const shown = active ?? pick
  const avgX = px(chart.ax.mean)
  const avgY = py(chart.ay.mean)

  const wanted = [pick, ...matches.slice(0, 8), ...[...dots].sort((a, b) => b.far - a.far).slice(0, OUTLIERS)]
  const labels = placeLabels(
    [...new Set(wanted)].map((d) => ({ ...d, text: surname(d.p.name) })),
    bounds,
    // Keep names off the average captions.
    [{ x: avgX + 2, y: bounds.top, w: 90, h: 16 }, { x: bounds.right - 92, y: avgY - 18, w: 92, h: 16 }],
  )

  const nearest = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    let best = null
    let gap = HIT
    for (const d of dots) {
      const dist = Math.hypot(d.x - mx, d.y - my)
      if (dist < gap) {
        best = d
        gap = dist
      }
    }
    return best
  }
  const open = (d) => navigate(`/players/${d.p.id}${suffix}`)

  const onPointerDown = (e) => {
    const hit = nearest(e)
    setPress({ type: e.pointerType, repeat: hit != null && hit.p.id === activeId })
    if (hit) setActiveId(hit.p.id)
  }
  // A mouse click opens straight away; a finger reads first and opens on the second tap.
  const onClick = (e) => {
    const hit = nearest(e)
    if (hit && (press.type === 'mouse' || press.repeat)) open(hit)
  }
  const onKeyDown = (e) => {
    if (e.key === 'Escape') return setActiveId(null)
    if (e.key === 'Enter' && active) return open(active)
    const axis = { ArrowLeft: ['x', -1], ArrowRight: ['x', 1], ArrowUp: ['y', -1], ArrowDown: ['y', 1] }[e.key]
    if (!axis) return undefined
    e.preventDefault()
    const [key, step] = axis
    const ordered = [...dots].sort((a, b) => a[key] - b[key] || a.p.id - b.p.id)
    const at = ordered.indexOf(shown)
    return setActiveId(ordered[Math.max(0, Math.min(ordered.length - 1, at + step))].p.id)
  }

  const say = (d) => `${d.p.name}, ${d.p.team}: ${formatValue(d.vx, x)} ${x.label}, ${formatValue(d.vy, y)} ${y.label}`
  const flipped = [x, y].filter((m) => m.lower_is_better).map((m) => shortLabel(m))

  return (
    <div className="mt-3">
      {pickers}

      {/* Scout reports from above the plot and never sits among the data. */}
      <div className="mt-4 flex items-center gap-3 border-t-2 border-ink pt-3">
        <Scout state={active ? 'tracking' : 'highlighting'} height={44} title="" className="shrink-0" />
        <p className="text-body text-ink">
          <span className="font-semibold">Scout's eye:</span>{' '}
          <Link to={`/players/${pick.p.id}${suffix}`} className="font-semibold text-link hover:underline">{pick.p.name}</Link>{' '}
          {chart.judged ? 'stands furthest toward the better corner' : 'sits furthest from the pack'}, with{' '}
          <span className="tabular-nums">{formatValue(pick.vy, y)}</span> {y.label.toLowerCase()} and{' '}
          <span className="tabular-nums">{formatValue(pick.vx, x)}</span> {x.label.toLowerCase()}.
        </p>
      </div>

      <div ref={ref} className="mt-3 w-full">
        <svg
          width={width}
          height={height}
          role="application"
          tabIndex={0}
          aria-label={`${y.label} against ${x.label}, ${dots.length} players. Use the arrow keys to move between players and Enter to open one.`}
          onPointerMove={(e) => e.pointerType === 'mouse' && setActiveId(nearest(e)?.p.id ?? null)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActiveId(null)}
          onPointerDown={onPointerDown}
          onClick={onClick}
          onKeyDown={onKeyDown}
          onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActiveId(pick.p.id)}
          className="block max-w-full cursor-crosshair touch-pan-y rounded-md select-none"
        >
          <rect x={bounds.left} y={bounds.top} width={bounds.right - bounds.left} height={bounds.bottom - bounds.top} fill="var(--surface)" />
          {niceTicks(...chart.dx, width < 500 ? 4 : 7).map((t) => (
            <g key={t}>
              <line x1={px(t)} x2={px(t)} y1={bounds.top} y2={bounds.bottom} stroke="var(--border)" />
              <text x={px(t)} y={bounds.bottom + 15} textAnchor="middle" fontSize="11" fill="var(--ink-muted)" className="tabular-nums">
                {tickText(t, x)}
              </text>
            </g>
          ))}
          {niceTicks(...chart.dy).map((t) => (
            <g key={t}>
              <line x1={bounds.left} x2={bounds.right} y1={py(t)} y2={py(t)} stroke="var(--border)" />
              <text x={bounds.left - 7} y={py(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-muted)" className="tabular-nums">
                {tickText(t, y)}
              </text>
            </g>
          ))}
          <g stroke="var(--ink-muted)" strokeDasharray="5 4">
            <line x1={avgX} x2={avgX} y1={bounds.top} y2={bounds.bottom} />
            <line x1={bounds.left} x2={bounds.right} y1={avgY} y2={avgY} />
          </g>
          <Dots dots={dots} dim={matches.length > 0} />
          {matches.map((d) => <circle key={d.p.id} cx={d.x} cy={d.y} r="5" fill="var(--ink)" />)}
          <circle cx={pick.x} cy={pick.y} r="8" fill="none" stroke="var(--volt-strong)" strokeWidth="3" />
          <g fontSize="11" fill="var(--ink)" stroke="var(--surface)" strokeWidth="3" paintOrder="stroke" fontWeight="600">
            {labels.map((l) => <text key={l.p.id} x={l.box.x} y={l.box.y + 11}>{l.text}</text>)}
          </g>
          <g fontSize="11" fill="var(--ink-muted)" stroke="var(--surface)" strokeWidth="3" paintOrder="stroke">
            <text x={avgX + 5} y={bounds.top + 12}>Avg {tickText(chart.ax.mean, x)}</text>
            <text x={bounds.right - 5} y={avgY - 5} textAnchor="end">Avg {tickText(chart.ay.mean, y)}</text>
          </g>
          {active && (
            <circle cx={active.x} cy={active.y} r="7" fill="var(--data-1)" stroke="var(--ink)" strokeWidth="2" />
          )}
          {chart.judged && (
            <text x={bounds.right} y={14} textAnchor="end" fontSize="11" fontWeight="700" fill="var(--ink)">
              {x.neutral ? 'Better ↑' : y.neutral ? 'Better →' : 'Better ↗'}
            </text>
          )}
          <text x={0} y={14} fontSize="12" fontWeight="600" fill="var(--ink)">
            {y.label}
          </text>
          <text x={(bounds.left + bounds.right) / 2} y={height - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ink)">
            {x.label}
          </text>
        </svg>
      </div>

      <Readout d={shown} x={x} y={y} suffix={suffix} />
      <p aria-live="polite" className="sr-only">{active ? say(active) : ''}</p>
      <p className="mt-2 text-caption text-ink-muted">
        {query && !matches.length && <strong className="text-ink">No plotted player matches "{query}". </strong>}
        {dots.length.toLocaleString('en-US')} players. Dashed lines are the average of every qualified player in this group.
        {flipped.length > 0 && ` Reversed axis, because lower is better: ${flipped.join(' and ')}.`}
      </p>
      <Glossary title="What these two numbers mean" metrics={[y, x]} />
    </div>
  )
}

const Dots = memo(function Dots({ dots, dim }) {
  return dots.map((d) => (
    <circle key={d.p.id} cx={d.x} cy={d.y} r="4" fill="var(--data-1)" fillOpacity={dim ? 0.18 : 0.5} stroke="var(--data-1)" strokeOpacity={dim ? 0.2 : 0.8} />
  ))
}, (a, b) => a.dim === b.dim && a.dots.length === b.dots.length && a.dots.every((d, i) => d.x === b.dots[i].x && d.y === b.dots[i].y))

// Always in the same place, so it reads the same for a pointer, a finger or the keyboard.
function Readout({ d, x, y, suffix }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-border py-2">
      <div className="flex min-w-0 basis-full items-center gap-2 sm:basis-56">
        <Avatar src={d.p.headshot} name={d.p.name} className="size-9 text-caption" />
        <div className="min-w-0">
          <p className="truncate text-body-strong text-ink">{d.p.name}</p>
          <p className="text-caption text-ink-muted">{d.p.team} {d.p.position}, {d.p.games_played} GP</p>
        </div>
      </div>
      {[y, x].map((meta, i) => (
        <p key={meta.id} className="text-caption text-ink-muted">
          <span className="mr-1.5 font-display text-heading-2 tabular-nums text-ink">{formatValue(i === 0 ? d.vy : d.vx, meta)}</span>
          {shortLabel(meta)}
        </p>
      ))}
      <Link to={`/players/${d.p.id}${suffix}`} className="ml-auto text-label font-semibold text-link hover:underline">Open player</Link>
    </div>
  )
}
