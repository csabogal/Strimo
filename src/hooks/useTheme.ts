import { useCallback, useEffect, useState } from 'react'

export type ThemeMode = 'light' | 'dark'

const getInitialTheme = (): ThemeMode => {
  if (typeof window === 'undefined') return 'dark'
  const stored = localStorage.getItem('theme')
  if (stored === 'light' || stored === 'dark') return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const applyThemeClass = (mode: ThemeMode) => {
  if (mode === 'dark') {
    document.documentElement.classList.add('dark')
  } else {
    document.documentElement.classList.remove('dark')
  }
}

export const useTheme = () => {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme)

  useEffect(() => {
    applyThemeClass(theme)
  }, [theme])

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = (event: MediaQueryListEvent) => {
      if (!localStorage.getItem('theme')) {
        const next: ThemeMode = event.matches ? 'dark' : 'light'
        applyThemeClass(next)
        setTheme(next)
      }
    }
    media.addEventListener('change', listener)
    return () => media.removeEventListener('change', listener)
  }, [])

  const toggleTheme = useCallback(() => {
    const commitToggle = () => {
      const isDarkNow = document.documentElement.classList.toggle('dark')
      const next: ThemeMode = isDarkNow ? 'dark' : 'light'
      localStorage.setItem('theme', next)
      setTheme(next)
    }

    const docWithTransition = document as Document & {
      startViewTransition?: (cb: () => void) => unknown
    }

    if (typeof docWithTransition.startViewTransition === 'function') {
      docWithTransition.startViewTransition(commitToggle)
    } else {
      commitToggle()
    }
  }, [])

  return { theme, toggleTheme }
}
