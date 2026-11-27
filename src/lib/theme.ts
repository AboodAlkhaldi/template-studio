'use client'

import { useCallback, useEffect, useState } from 'react'
import { THEME_KEY } from './theme-key'

export type Theme = 'dark' | 'light'

/** Site interface theme only — the generated post images are not affected. Dark is the default. */
export function useTheme() {
  const [theme, setThemeState] = useState<Theme>('dark')

  useEffect(() => {
    if (window.localStorage.getItem(THEME_KEY) === 'light') setThemeState('light')
  }, [])

  const setTheme = useCallback((t: Theme) => {
    window.localStorage.setItem(THEME_KEY, t)
    document.documentElement.dataset.theme = t
    setThemeState(t)
  }, [])

  return { theme, setTheme }
}
