import { useEffect, useRef } from 'react'

/**
 * A menu made from <details>, so it opens without JavaScript and reports its
 * state to screen readers. Put the returned ref on it, and Escape or a tap or
 * focus outside closes it; Escape also gives focus back to its button.
 */
export function useDismissableDetails() {
  const ref = useRef(null)
  useEffect(() => {
    const menu = ref.current
    const close = (refocus) => {
      if (!menu.open) return
      menu.open = false
      if (refocus) menu.querySelector('summary').focus()
    }
    const onKey = (e) => e.key === 'Escape' && close(menu.contains(document.activeElement))
    const onOutside = (e) => !menu.contains(e.target) && close(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onOutside)
    document.addEventListener('focusin', onOutside)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onOutside)
      document.removeEventListener('focusin', onOutside)
    }
  }, [])
  return ref
}
