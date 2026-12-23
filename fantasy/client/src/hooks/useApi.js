import { useCallback, useEffect, useState } from 'react'

const API_BASE = import.meta.env.VITE_API_URL ?? ''

// Fetches an API path (null = idle). `data` holds the last response while the next one loads;
// `stale` says it answered a different path, so don't show it under the new one's name.
export function useApi(path) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ key: null, path: null, data: null, error: null, status: null })
  const key = path == null ? null : `${attempt}:${path}`

  useEffect(() => {
    if (path == null) return undefined
    const controller = new AbortController()
    fetch(`${API_BASE}${path}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status })
        const data = await res.json()
        setResult({ key, path, data, error: null, status: res.status })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setResult({ key, path, data: null, error, status: error.status ?? null })
      })
    return () => controller.abort()
  }, [path, key])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const loading = key != null && result.key !== key

  return {
    data: key == null ? null : result.data,
    error: key == null || loading ? null : result.error,
    status: key == null || loading ? null : result.status,
    loading,
    stale: path != null && result.data != null && result.path !== path,
    retry,
  }
}
