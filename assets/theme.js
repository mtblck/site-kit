/*
 * Runs before first paint (a blocking script in <head>), so the correct
 * palette is on <html> when the page renders; doing it in React would show a
 * light flash on every load for anyone using the dark theme.
 *
 * A file rather than an inline script, because the CSP is script-src 'self'
 * with no hashes: inline, the browser would refuse to run it.
 * The build fails if an inline script comes back (build/check.js).
 */
;(function () {
  try {
    var stored = localStorage.getItem('mb-theme')
    // A visitor's own choice wins; otherwise follow the device. Dark is the
    // fallback when neither says anything.
    var theme =
      stored === 'light' || stored === 'dark'
        ? stored
        : window.matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark'
    document.documentElement.dataset.theme = theme
  } catch {
    /* storage can throw in private mode; the dark default already applies */
  }
})()
