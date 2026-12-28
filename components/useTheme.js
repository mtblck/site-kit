import { useCallback, useEffect, useSyncExternalStore } from 'react'

const KEY = 'mb-theme'

/** Safari private mode and quota exhaustion both throw; a theme is never worth a crash. */
const read = () => {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

// The theme lives on <html data-theme>, where assets/theme.js sets it before
// first paint. React reads it from there rather than keeping its own copy.
const listeners = new Set()
const apply = (theme) => {
  document.documentElement.dataset.theme = theme
  listeners.forEach((l) => l())
}
const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const getSnapshot = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
// Pages are prerendered with dark, so
// hydration starts there and React then moves to the real value before paint.
const getServerSnapshot = () => 'dark'

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  // Follow the device until the visitor makes an explicit choice.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)')
    // Asked again on each change: the choice may have been made since.
    const onChange = (event) => read() ?? apply(event.matches ? 'light' : 'dark')
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const toggle = useCallback(() => {
    const next = getSnapshot() === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* ignore */
    }
    apply(next)
  }, [])

  return [theme, toggle]
}
