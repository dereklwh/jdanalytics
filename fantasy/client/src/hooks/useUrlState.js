import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

// Page selections kept in the query string, so reload and Back keep them.
export function useUrlState() {
  const [params, setParams] = useSearchParams()
  // Several keys at once. Replaces the history entry unless `push`; empty values delete.
  const patch = useCallback(
    (values, { push = false } = {}) => setParams((now) => {
      const next = new URLSearchParams(now)
      for (const [key, value] of Object.entries(values)) {
        if (value == null || value === '') next.delete(key)
        else next.set(key, value)
      }
      return next
    }, { replace: !push }),
    [setParams],
  )
  // One choice, with its own history entry so Back undoes it.
  const set = useCallback((key, value) => patch({ [key]: value }, { push: true }), [patch])
  // The value of `key` when it is one of `allowed`, else the first (default) entry.
  const pick = (key, allowed) => (allowed.includes(params.get(key)) ? params.get(key) : allowed[0])
  return { params, set, patch, pick }
}
