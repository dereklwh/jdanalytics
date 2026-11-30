import { SCOUT_ROLE_COLORS as C, SCOUT_STATES } from './scoutStates'

// Leaf and accent shapes get classes so callers can animate them.
const ROLE_CLASS = { leaf: 'jda-leaf', accent: 'jda-accent' }

function ScoutElement({ el }) {
  const common = { transform: el.transform, className: ROLE_CLASS[el.fill] ?? ROLE_CLASS[el.stroke] }
  if (el.t === 'g') {
    return <g {...common}>{el.kids.map((k, i) => <ScoutElement key={i} el={k} />)}</g>
  }
  // Matches JDA.Scout in design/components/bundle.js: stroked paths are outline-only,
  // while circles, ellipses and rects can carry a fill and a stroke together.
  const stroke = el.stroke ? { stroke: C[el.stroke], strokeWidth: el.sw } : {}
  if (el.t === 'path') {
    const paint = el.stroke
      ? {
        ...stroke,
        fill: 'none',
        strokeLinecap: el.cap ? 'round' : undefined,
        strokeLinejoin: el.join ? 'round' : undefined,
      }
      : { fill: C[el.fill], fillRule: el.rule ? 'evenodd' : undefined }
    return <path d={el.d} {...common} {...paint} />
  }
  const fill = { fill: el.fill ? C[el.fill] : 'none', ...stroke }
  if (el.t === 'circle') return <circle cx={el.cx} cy={el.cy} r={el.r} {...common} {...fill} />
  if (el.t === 'ellipse') return <ellipse cx={el.cx} cy={el.cy} rx={el.rx} ry={el.ry} {...common} {...fill} />
  return <rect x={el.x} y={el.y} width={el.w} height={el.h} rx={el.rx} {...common} {...fill} />
}

export default function Scout({ state = 'default', height = 64, title, className, ...rest }) {
  const s = SCOUT_STATES[state] ?? SCOUT_STATES.default
  const label = title ?? `Scout, ${s.title.toLowerCase()}`
  return (
    <svg
      viewBox="-10 -4 108 66"
      height={height}
      width={(height * 108) / 66}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      className={className}
      {...rest}
    >
      {s.els.map((el, i) => <ScoutElement key={i} el={el} />)}
    </svg>
  )
}
