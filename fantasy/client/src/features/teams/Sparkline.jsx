import { formatMetric } from '../../utils/format'

const W = 68
const H = 28

// Rolling xG share against an even split. Fixed scale, so teams compare down the column.
export default function Sparkline({ trend = [] }) {
  const points = trend.filter((p) => p.xgf_pct != null)
  if (points.length < 2) return <span className="text-ink-muted">-</span>
  const x = (i) => 3 + (i / (points.length - 1)) * (W - 6)
  const y = (v) => 3 + (1 - (Math.min(0.65, Math.max(0.35, v)) - 0.35) / 0.3) * (H - 6)
  const last = points[points.length - 1].xgf_pct
  return (
    <svg
      width={W}
      height={H}
      role="img"
      aria-label={`10-game expected goal share, from ${formatMetric(points[0].xgf_pct, 'pct1')} to ${formatMetric(last, 'pct1')}`}
      className="inline-block align-middle"
    >
      <line x1="0" x2={W} y1={y(0.5)} y2={y(0.5)} stroke="var(--border-control)" strokeDasharray="3 3" />
      <path
        d={points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.xgf_pct).toFixed(1)}`).join('')}
        fill="none"
        stroke="var(--ink)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx={x(points.length - 1)} cy={y(last)} r="3" fill={last >= 0.5 ? 'var(--data-1)' : 'var(--data-2)'} />
    </svg>
  )
}
