import { useState } from 'react'
import { formatMetric } from '../../utils/format'
import { niceTicks } from './plotMath'
import { useWidth } from '../../hooks/useWidth'

const PAD = { top: 24, right: 14, bottom: 40, left: 46 }
const pct = (v) => formatMetric(v, 'pct1')
const axisPct = (v) => `${Math.round(v * 100)}%`

// Predicted against what happened. On the diagonal, the model is telling the truth.
// `missed` is null when there is no pass rule, so nothing is judged.
export default function CalibrationChart({ buckets, missed }) {
  const [ref, width] = useWidth()
  const [at, setAt] = useState(null)
  const height = Math.min(width, 440)
  const top = Math.min(1, Math.max(...buckets.flatMap((b) => [b.predicted, b.actual])) * 1.08)
  const most = Math.max(...buckets.map((b) => b.n))
  const x = (v) => PAD.left + (v / top) * (width - PAD.left - PAD.right)
  const y = (v) => height - PAD.bottom - (v / top) * (height - PAD.top - PAD.bottom)
  const radius = (n) => 4 + 7 * Math.sqrt(n / most)
  const sorted = [...buckets].sort((a, b) => a.predicted - b.predicted)
  const active = at == null ? null : sorted[at]
  const say = (b) => `Model said ${pct(b.predicted)}, ${pct(b.actual)} went in, ${formatMetric(b.n, 'int')} shots${missed?.(b) ? ', outside the margin' : ''}`

  const nearest = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const gaps = sorted.map((b) => Math.hypot(x(b.predicted) - mx, y(b.actual) - my))
    setAt(gaps.indexOf(Math.min(...gaps)))
  }
  const onKeyDown = (e) => {
    const last = sorted.length - 1
    const from = at ?? 0
    const next = { ArrowLeft: Math.max(0, from - 1), ArrowRight: Math.min(last, from + 1), Home: 0, End: last, Escape: null }
    if (!(e.key in next)) return
    e.preventDefault()
    setAt(next[e.key])
  }

  return (
    <div ref={ref} className="min-w-0">
      <svg
        width={width}
        height={height}
        role="application"
        tabIndex={0}
        aria-label="Calibration chart: predicted goal chance against actual goal rate. Use the left and right arrow keys to read each group."
        onPointerMove={nearest}
        onPointerDown={nearest}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}
        onKeyDown={onKeyDown}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && setAt(0)}
        className="block max-w-full touch-pan-y rounded-md select-none"
      >
        {niceTicks(0, top).map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={PAD.top} y2={height - PAD.bottom} stroke="var(--border)" />
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border)" />
            <text x={x(t)} y={height - PAD.bottom + 15} textAnchor="middle" fontSize="11" fill="var(--ink-muted)">{axisPct(t)}</text>
            <text x={PAD.left - 7} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-muted)">{axisPct(t)}</text>
          </g>
        ))}
        <line x1={x(0)} y1={y(0)} x2={x(top)} y2={y(top)} stroke="var(--ink-muted)" strokeDasharray="5 4" />
        <path
          d={sorted.map((b, i) => `${i ? 'L' : 'M'}${x(b.predicted)} ${y(b.actual)}`).join('')}
          fill="none"
          stroke="var(--data-1)"
          strokeWidth="2"
        />
        {sorted.map((b, i) => (
          <circle
            key={i}
            cx={x(b.predicted)}
            cy={y(b.actual)}
            r={radius(b.n)}
            fill={missed?.(b) ? 'var(--data-2)' : 'var(--data-1)'}
            stroke={at === i ? 'var(--ink)' : 'var(--surface)'}
            strokeWidth="2"
          />
        ))}
        {missed && sorted.filter(missed).map((b) => (
          // Beside and below the dot, clear of the line; flipped when it would run off the edge.
          <text
            key={b.bucket}
            x={x(b.predicted) + (x(b.predicted) > width - 110 ? -1 : 1) * (radius(b.n) + 5)}
            y={y(b.actual) + 9}
            textAnchor={x(b.predicted) > width - 110 ? 'end' : 'start'}
            fontSize="11"
            fontWeight="600"
            fill="var(--ink)"
          >
            {b.bucket} missed
          </text>
        ))}
        <text x={0} y={13} fontSize="12" fontWeight="600" fill="var(--ink)">Share that went in</text>
        <text x={(PAD.left + width - PAD.right) / 2} y={height - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ink)">
          Chance the model gave
        </text>
      </svg>
      <p aria-live="polite" className="min-h-11 border-y border-border py-2 text-label text-ink tabular-nums">
        {active ? `${say(active)}.` : 'Point at, tap or use the arrow keys to read a group.'}
      </p>
      <p className="mt-2 text-caption text-ink-muted">
        Each dot is a group of similar shots; bigger dots hold more. The dashed line is a perfect match{missed ? ', and orange marks a miss' : ''}.
      </p>
      <details className="mt-3 border-y border-border">
        <summary className="cursor-pointer py-2.5 text-label font-semibold text-ink">Show the numbers</summary>
        <table className="mb-3 w-full text-right text-table tabular-nums">
          <thead className="text-caption text-ink-muted">
            <tr>
              <th scope="col" className="py-1 text-left font-semibold">Model said</th>
              <th scope="col" className="py-1 font-semibold">Went in</th>
              <th scope="col" className="py-1 font-semibold">Shots</th>
              {missed && <th scope="col" className="py-1 font-semibold">Verdict</th>}
            </tr>
          </thead>
          <tbody>
            {sorted.map((b, i) => (
              <tr key={i} className="border-t border-border">
                <td className="py-1 text-left">{pct(b.predicted)}</td>
                <td>{pct(b.actual)}</td>
                <td>{formatMetric(b.n, 'int')}</td>
                {missed && <td>{missed(b) ? 'Missed' : 'Close'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}
