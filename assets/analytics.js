/*
 * Vercel Web Analytics: cookieless page views, for Vercel's own dashboard.
 *
 * Vercel serves /_vercel/insights/ only on its own deployments, so the script
 * is left out on localhost, where it would 404 and fail `site-kit verify`.
 * A file rather than an inline script, because the CSP is script-src 'self'.
 *
 * It honors the same opt-outs as peepless (components/count.js), as
 * mattblack.space/privacy promises: Global Privacy Control, and ?mb-ignore, which peepless stores as
 * "peepless:ignore" in localStorage (?mb-ignore=off clears it).
 */
;(function () {
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return
  if (navigator.globalPrivacyControl) return
  var param = new URLSearchParams(location.search).get('mb-ignore')
  var ignored = false
  try {
    ignored = localStorage.getItem('peepless:ignore') === '1'
  } catch {
    // Storage blocked: go by the address alone.
  }
  if (param === 'off') ignored = false
  else if (param !== null) ignored = true
  if (ignored) return
  // What's after the # stays in the browser: only the page is counted.
  window.va =
    window.va ||
    function () {
      ;(window.vaq = window.vaq || []).push(arguments)
    }
  window.va('beforeSend', function (event) {
    return Object.assign({}, event, { url: event.url.split('#')[0] })
  })
  var s = document.createElement('script')
  s.defer = true
  s.src = '/_vercel/insights/script.js'
  document.head.appendChild(s)
})()
