import { useLayoutEffect, useRef } from 'react'

// Keeps a box at its last loaded height while its content is swapped for a loading state.
export function useHeldHeight(loading) {
  const box = useRef(null)
  const height = useRef(0)
  useLayoutEffect(() => {
    if (!box.current) return
    box.current.style.minHeight = loading && height.current ? `${height.current}px` : ''
    if (!loading) height.current = box.current.offsetHeight
  })
  return box
}
