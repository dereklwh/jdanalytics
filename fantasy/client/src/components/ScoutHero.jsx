import { useEffect, useRef, useState } from 'react'
import { Scout } from './ui'
import { cx } from './ui/cx'

// Each tap plays one of these: a motion plus one of Scout's drawn states or hockey scenes.
const REACTIONS = [
  { name: 'hop', state: 'happy', ms: 800 },
  { name: 'celebrate', state: 'celebrating', ms: 1000 },
  { name: 'startle', state: 'surprised', ms: 800 },
  { name: 'discover', state: 'discovering', ms: 1100 },
  { name: 'think', state: 'thinking', ms: 1200 },
  { name: 'hop', state: 'hockey-stick', ms: 900 },
  { name: 'celebrate', state: 'hockey-goal', ms: 1100 },
]

const pickNext = (last) => {
  const options = REACTIONS.filter((r) => r !== last)
  return options[Math.floor(Math.random() * options.length)]
}

// One small bird that reacts when tapped. Its box leaves room on the right for the stick and net.
export default function ScoutHero({ height = 48 }) {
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
    <button type="button" onClick={react} aria-label="Say hi to Scout" className="shrink-0 cursor-pointer rounded-md">
      <Scout
        key={taps}
        state={reaction?.state ?? 'default'}
        height={height}
        title=""
        className={cx('scout-react pointer-events-none block overflow-visible', reaction && `scout-${reaction.name}`)}
      />
    </button>
  )
}
