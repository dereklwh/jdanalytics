import { W, W_STACKED, BODY, LEAF, WORDS, JD2, AN2, JD_LETTERS, LEAFMARK, DOT, EYE } from './logoPaths'

// Fixed brand tile colours (design/logos/*.svg); the only raw hex in the UI layer.
const TILE_INK = '#0b1220'
const SNOW = '#eef2f7'
const VOLT = '#d4ff3a'
const VOLT_DEEP = '#6f8f00'
const WHITE = '#ffffff'
const WHITE_EDGE = '#dfe3ea'

const BIRD_SCALE = 'translate(32 33) scale(0.66) translate(-32 -32)'
const MONO_SCALE = 'translate(32 32) scale(0.72) translate(-32 -32)'

function Bird({ ink, leaf, transform }) {
  return (
    <g transform={transform}>
      <path fillRule="evenodd" d={BODY} fill={ink} />
      <path d={LEAF} fill={leaf} />
    </g>
  )
}

function Tile({ dark }) {
  return dark ? (
    <>
      <rect width="64" height="64" rx="14" fill={TILE_INK} />
      <rect x="0.5" y="0.5" width="63" height="63" rx="13.5" fill="none" stroke="var(--border)" />
    </>
  ) : (
    <rect x="0.5" y="0.5" width="63" height="63" rx="13.5" fill={WHITE} stroke={WHITE_EDGE} />
  )
}

export default function Logo({ variant = 'horizontal', tone, height = 32, title = 'jdanalytics', className }) {
  const kind = variant === 'mark' ? 'bird' : variant
  const ink = 'var(--ink)'
  const leaf = 'var(--volt-strong)'
  let width = 64
  let content

  if (kind === 'square') {
    content = (
      <>
        <rect width="64" height="64" rx="14" fill={TILE_INK} />
        <rect x="0.5" y="0.5" width="63" height="63" rx="13.5" fill="none" stroke="var(--border)" />
        <Bird ink={SNOW} leaf={VOLT} transform={BIRD_SCALE} />
      </>
    )
  } else if (kind === 'circle') {
    content = (
      <>
        <circle cx="32" cy="32" r="32" fill={VOLT} />
        <Bird ink={TILE_INK} leaf={TILE_INK} transform={BIRD_SCALE} />
      </>
    )
  } else if (kind === 'monogram' && !tone) {
    content = (
      <>
        <path d={JD_LETTERS} fill={ink} />
        <circle cx={DOT[0]} cy={DOT[1]} r={DOT[2]} fill={leaf} />
      </>
    )
  } else if (kind === 'monogram') {
    const dark = tone === 'dark'
    content = (
      <>
        <Tile dark={dark} />
        <g transform={MONO_SCALE}>
          <path d={JD_LETTERS} fill={dark ? SNOW : TILE_INK} />
          <circle cx={DOT[0]} cy={DOT[1]} r={DOT[2]} fill={dark ? VOLT : VOLT_DEEP} />
        </g>
      </>
    )
  } else if (kind === 'leafmark') {
    const dark = tone !== 'light'
    content = (
      <>
        <Tile dark={dark} />
        <path d={LEAFMARK} fill={dark ? VOLT : VOLT_DEEP} />
        <circle cx={EYE[0]} cy={EYE[1]} r={EYE[2]} fill={dark ? SNOW : TILE_INK} />
      </>
    )
  } else if (kind === 'stacked') {
    width = W_STACKED
    content = (
      <>
        <Bird ink={ink} leaf={leaf} />
        <path d={JD2} fill={ink} />
        <path d={AN2} fill={ink} />
      </>
    )
  } else if (kind === 'bird') {
    content = <Bird ink={ink} leaf={leaf} />
  } else {
    width = W
    content = (
      <>
        <Bird ink={ink} leaf={leaf} />
        <path d={WORDS} fill={ink} />
      </>
    )
  }

  return (
    <svg
      viewBox={`0 0 ${width} 64`}
      height={height}
      width={(height * width) / 64}
      role="img"
      className={['block shrink-0', className].filter(Boolean).join(' ')}
    >
      <title>{title}</title>
      {content}
    </svg>
  )
}
