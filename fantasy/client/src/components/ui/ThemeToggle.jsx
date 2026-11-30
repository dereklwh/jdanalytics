import { FiMonitor, FiMoon, FiSun } from 'react-icons/fi'
import { useTheme } from '../../theme/ThemeProvider'

const ORDER = ['light', 'dark', 'system']
const ICON = { light: FiSun, dark: FiMoon, system: FiMonitor }

export default function ThemeToggle() {
  const { mode, setMode } = useTheme()
  const Icon = ICON[mode] ?? FiMonitor
  const next = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]
  return (
    <button
      type="button"
      onClick={() => setMode(next)}
      aria-label={`Theme: ${mode}. Switch to ${next}`}
      title={`Theme: ${mode}`}
      className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-ink-muted hover:bg-surface-sunken hover:text-ink"
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  )
}
