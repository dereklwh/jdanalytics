import { useSyncExternalStore } from 'react'

const QUERY = '(max-width: 639px)'

function subscribe(onChange) {
  const media = window.matchMedia(QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

// Phones show few table columns, so tables reorder theirs.
export function useNarrow() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false)
}
