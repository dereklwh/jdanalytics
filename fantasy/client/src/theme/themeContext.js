import { createContext, useContext } from 'react'

export const ThemeContext = createContext({ mode: 'system', resolved: 'light', setMode: () => {} })

export const useTheme = () => useContext(ThemeContext)
