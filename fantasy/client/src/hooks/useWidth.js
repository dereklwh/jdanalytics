import { useCallback, useState } from 'react'

// A callback ref, so it also measures elements that mount after a loading state.
export function useWidth(initial = 640) {
  const [width, setWidth] = useState(initial)
  const ref = useCallback((node) => {
    if (!node) return undefined
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(entry.contentRect.width)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}
