import { useEffect, useRef, useState } from 'react'

const TWEEN_MS = 380

// Tween a list of numbers toward new targets (chart lines, stat values). Respects reduced motion.
export function useTweened(targets) {
  const [shown, setShown] = useState(targets)
  const shownRef = useRef(targets)
  const key = targets.join(',')

  useEffect(() => {
    const from = shownRef.current
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce || from.length !== targets.length) {
      shownRef.current = targets
      setShown(targets)
      return undefined
    }
    let frame
    const start = performance.now()
    const step = (now) => {
      const t = Math.min(1, (now - start) / TWEEN_MS)
      const ease = 1 - (1 - t) ** 3
      const next = targets.map((to, i) => from[i] + (to - from[i]) * ease)
      shownRef.current = next
      setShown(next)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
    // targets is rebuilt every render; key captures its contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return shown.length === targets.length ? shown : targets
}
