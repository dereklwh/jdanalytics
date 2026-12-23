import { useMemo, useState } from 'react'
import { useWidth } from '../../hooks/useWidth'
import { formatMetric, resolution, shortDate } from '../../utils/format'

const HEIGHT = 220
const PAD = { top: 12, right: 12, bottom: 24, left: 40 }

function scale(values, least) {
  let lo = Math.min(...values)
  let hi = Math.max(...values)
  if (lo >= 0 && lo < hi * 0.5) lo = 0
  if (hi === lo) hi = lo + 1
  const raw = Math.max((hi - lo) / 4, least)
  const power = 10 ** Math.floor(Math.log10(raw))
  const printable = (s) => Math.abs(s / least - Math.round(s / least)) < 1e-6
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw * (1 - 1e-9) && printable(s))
  const min = Math.floor(lo / step) * step
  const max = Math.ceil(hi / step) * step
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => Number((min + i * step).toFixed(6)))
  return { min, max, ticks }
}

// Lines over game dates. Each series: {id, label, color, dashed?, points: [{date, value}]}.
export default function RollingLine({ series = [], baseline = null, baselineLabel = 'Average', format = 'dec2' }) {
  const [ref, measured] = useWidth()
  const width = Math.max(240, measured)
  const [active, setActive] = useState(null)
  const dates = useMemo(() => [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort(), [series])
  const values = series.flatMap((s) => s.points.map((p) => p.value)).filter((v) => v != null)

  if (!values.length) return <div ref={ref} className="text-body text-ink-muted">No games to chart yet.</div>

  const { min, max, ticks } = scale(baseline == null ? values : [...values, baseline], resolution(format))
  const inner = width - PAD.left - PAD.right
  const bottom = HEIGHT - PAD.bottom
  const time = (d) => new Date(d).getTime()
  const span = time(dates[dates.length - 1]) - time(dates[0])
  const x = (date) => PAD.left + (span ? ((time(date) - time(dates[0])) / span) * inner : inner / 2)
  const y = (v) => bottom - ((v - min) / (max - min)) * (bottom - PAD.top)

  const line = (points) => {
    let pen = 'M'
    let d = ''
    for (const p of points) {
      if (p.value == null) {
        pen = 'M'
        continue
      }
      d += `${pen}${x(p.date).toFixed(1)} ${y(p.value).toFixed(1)}`
      pen = 'L'
    }
    return d
  }

  // Each series' latest point on or before the date under the pointer.
  const date = active == null ? null : dates[Math.min(active, dates.length - 1)]
  const readings = date == null ? [] : series.map((s) => ({ ...s, point: s.points.findLast((p) => p.date <= date) }))
  const spoken = date == null
    ? ''
    : `${shortDate(date)}: ${readings.map((r) => `${r.label} ${formatMetric(r.point?.value, format)}`).join(', ')}`

  const pointAt = (e) => {
    const left = e.clientX - e.currentTarget.getBoundingClientRect().left
    let best = 0
    for (let i = 1; i < dates.length; i += 1) {
      if (Math.abs(x(dates[i]) - left) < Math.abs(x(dates[best]) - left)) best = i
    }
    setActive(best)
  }
  const onKeyDown = (e) => {
    const last = dates.length - 1
    const from = active ?? last
    const next = { ArrowLeft: Math.max(0, from - 1), ArrowRight: Math.min(last, from + 1), Home: 0, End: last, Escape: null }
    if (!(e.key in next)) return
    e.preventDefault()
    setActive(next[e.key])
  }

  // The middle date is dropped when uneven game spacing would print it over an end label.
  const xTicks = [...new Set([0, Math.round((dates.length - 1) / 2), dates.length - 1])]
    .filter((i) => i === 0 || i === dates.length - 1 || Math.min(x(dates[i]) - x(dates[0]), x(dates[dates.length - 1]) - x(dates[i])) > 56)

  return (
    <div className="min-w-0">
      {(series.length > 1 || baseline != null) && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-muted">
          {series.map((s) => (
            <li key={s.id} className="flex items-center gap-1.5">
              <LineKey color={s.color} dashed={s.dashed} />
              {s.label}
            </li>
          ))}
          {baseline != null && (
            <li className="flex items-center gap-1.5">
              <LineKey color="var(--ink-muted)" dashed />
              {baselineLabel} {formatMetric(baseline, format)}
            </li>
          )}
        </ul>
      )}
      <div ref={ref} className="relative">
        <svg
          width={width}
          height={HEIGHT}
          role="application"
          aria-label={`${series.map((s) => s.label).join(' and ')} by game date. Use the left and right arrow keys to read a date.`}
          tabIndex={0}
          onPointerMove={pointAt}
          onPointerDown={pointAt}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
          onKeyDown={onKeyDown}
          onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive(dates.length - 1)}
          onBlur={() => setActive(null)}
          className="block max-w-full touch-pan-y rounded-sm [&:focus:not(:focus-visible)]:outline-none"
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border)" />
              <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-muted)" className="tabular-nums">
                {formatMetric(t, format)}
              </text>
            </g>
          ))}
          {xTicks.map((i) => (
            <text
              key={i}
              x={x(dates[i])}
              y={HEIGHT - 6}
              textAnchor={dates.length === 1 ? 'middle' : i === 0 ? 'start' : i === dates.length - 1 ? 'end' : 'middle'}
              fontSize="11"
              fill="var(--ink-muted)"
            >
              {shortDate(dates[i])}
            </text>
          ))}
          {baseline != null && (
            <line x1={PAD.left} x2={width - PAD.right} y1={y(baseline)} y2={y(baseline)} stroke="var(--ink-muted)" strokeWidth="1.5" strokeDasharray="6 4" />
          )}
          {series.map((s) => (
            <path
              key={s.id}
              d={line(s.points)}
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeDasharray={s.dashed ? '5 4' : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {/* A lone game has no line, so it gets a dot. */}
          {series.map((s) => s.points.length === 1 && s.points[0].value != null && (
            <circle key={s.id} cx={x(s.points[0].date)} cy={y(s.points[0].value)} r="4" fill={s.color} />
          ))}
          {date != null && (
            <g>
              <line x1={x(date)} x2={x(date)} y1={PAD.top} y2={bottom} stroke="var(--ink-muted)" />
              {readings.map((r) => r.point?.value != null && (
                <circle key={r.id} cx={x(r.point.date)} cy={y(r.point.value)} r="4.5" fill={r.color} stroke="var(--bg)" strokeWidth="2" />
              ))}
            </g>
          )}
        </svg>
        {date != null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 z-10 w-max rounded-md border border-border bg-surface px-2.5 py-1.5 text-caption shadow-md"
            style={{ left: x(date), transform: `translateX(${x(date) > width / 2 ? 'calc(-100% - 8px)' : '8px'})` }}
          >
            <p className="text-ink-muted">{shortDate(date)}</p>
            {readings.map((r) => (
              <p key={r.id} className="flex items-center gap-1.5 text-ink">
                <LineKey color={r.color} dashed={r.dashed} />
                <span className="font-semibold tabular-nums">{formatMetric(r.point?.value, format)}</span>
                <span className="text-ink-muted">{r.label}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <p aria-live="polite" className="sr-only">{spoken}</p>
    </div>
  )
}

function LineKey({ color, dashed }) {
  return (
    <svg width="16" height="4" aria-hidden="true" className="shrink-0">
      <line x1="0" x2="16" y1="2" y2="2" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '5 3' : undefined} />
    </svg>
  )
}
