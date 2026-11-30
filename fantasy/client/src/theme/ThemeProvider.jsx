import { useCallback, useEffect, useMemo, useState } from 'react'
import { ThemeContext } from './themeContext'

// Re-export keeps the contract import path; the hook lives apart for fast-refresh.
// eslint-disable-next-line react-refresh/only-export-components
export { useTheme } from './themeContext'

const STORAGE_KEY = 'jda-theme'
const QUERY = '(prefers-color-scheme: dark)'

function readMode() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  } catch { /* storage unavailable */ }
  return 'system'
}

export function ThemeProvider({ children }) {
  const [mode, setModeState] = useState(readMode)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(QUERY).matches)

  useEffect(() => {
    const mql = window.matchMedia(QUERY)
    const onChange = (e) => setSystemDark(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  const resolved = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode

  useEffect(() => {
    document.documentElement.dataset.theme = resolved
  }, [resolved])

  const setMode = useCallback((next) => {
    setModeState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch { /* storage unavailable */ }
  }, [])

  const value = useMemo(() => ({ mode, resolved, setMode }), [mode, resolved, setMode])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
