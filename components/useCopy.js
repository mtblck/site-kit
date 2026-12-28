import { useEffect, useRef, useState } from 'react'
import { track } from './count.js'

/**
 * Copying text to the clipboard, for command panels and
 * code samples: `copy()` writes it and counts a "copied" action, and
 * `status` says what happened ("Copied", or how to copy by hand), then clears
 * after `clearAfter` ms. `word` is the same in a word or two, for the button
 * itself, so a failure shows as well as being announced. Each site draws its
 * own button and status line.
 */
export function useCopy(text, { clearAfter = 2000, failed = 'Copy failed: select the text instead' } = {}) {
  const [status, setStatus] = useState('')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setStatus('Copied')
      track('copied')
    } catch {
      setStatus(failed)
    }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setStatus(''), clearAfter)
  }
  const word = status === '' ? 'Copy' : status === 'Copied' ? 'Copied' : 'Copy failed'
  return { status, word, copy }
}

/** Pointer clicks carry a click count; keyboard activation doesn't. Drops focus after a pointer click only. */
export function blurAfterPointer(event) {
  if (event.detail > 0) event.currentTarget.blur()
}
