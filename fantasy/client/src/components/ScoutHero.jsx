import { useEffect, useRef, useState } from 'react'
import { Scout } from './ui'
import { cx } from './ui/cx'
import { W, WORDS } from './ui/logoPaths'

// Each tap plays one of these: a motion plus one of Scout's drawn states or hockey scenes.
// Scenes with gear (stick, net) reach further right, so the wordmark steps further aside.
const REACTIONS = [
  { name: 'hop', state: 'happy', ms: 800 },
  { name: 'celebrate', state: 'celebrating', ms: 1000 },
  { name: 'startle', state: 'surprised', ms: 800 },
  { name: 'discover', state: 'discovering', ms: 1100 },
  { name: 'think', state: 'thinking', ms: 1200 },
  { name: 'hop', state: 'hockey-stick', ms: 900, wide: true },
  { name: 'celebrate', state: 'hockey-goal', ms: 1100, wide: true },
]

const pickNext = (last) => {
  const options = REACTIONS.filter((r) => r !== last)
  return options[Math.floor(Math.random() * options.length)]
}

// The horizontal lockup, split so Scout can react while the wordmark stays put.
export default function ScoutHero({ height = 72 }) {
  const unit = height / 64
  const [reaction, setReaction] = useState(null)
  const [taps, setTaps] = useState(0)
  const lastRef = useRef(null)
  const timerRef = useRef(null)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const react = () => {
    const next = pickNext(lastRef.current)
    lastRef.current = next
    setReaction(next)
    setTaps((n) => n + 1)
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setReaction(null), next.ms + 200)
  }

  return (
    <div className="flex items-start" style={{ height }}>
      <button
        type="button"
        onClick={react}
        aria-label="Say hi to Scout"
        className="relative shrink-0 cursor-pointer rounded-md"
        style={{ width: 64 * unit, height }}
      >
        <Scout
          key={taps}
          state={reaction?.state ?? 'default'}
          height={66 * unit}
          title=""
          className={cx('scout-react pointer-events-none absolute overflow-visible', reaction && `scout-${reaction.name}`)}
          style={{ left: -10 * unit, top: -4 * unit }}
        />
      </button>
      <svg
        viewBox={`64 0 ${W - 64} 64`}
        height={height}
        width={(W - 64) * unit}
        role="img"
        className={cx(
          'shrink-0 transition-transform duration-300 ease-out motion-reduce:transition-none',
          reaction && (reaction.wide ? 'translate-x-11' : 'translate-x-4'),
        )}
      >
        <title>jdanalytics</title>
        <path d={WORDS} fill="var(--ink)" />
      </svg>
    </div>
  )
}
