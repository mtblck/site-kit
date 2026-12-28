/**
 * Visit counts, through the peepless package. Daily totals only: a page view
 * sends its route *pattern* and, on an arrival, the referring site's hostname;
 * an action sends its name. peepless sends nothing off mattblack.space (so dev
 * and previews don't count), from automated browsers, while prerendered, from a
 * browser with Global Privacy Control on, or from a device opted out with
 * ?mb-ignore (stored per origin, so one opt-out covers every site there;
 * assets/analytics.js honors it too). mattblack.space/privacy says so.
 *
 * Each site counts as its own project, by URL: `base` is its path, so a click
 * from elsewhere on mattblack.space counts as a visit to it. The endpoint is
 * on the same origin, which a CSP of connect-src 'self' allows.
 */
import { start, track as send } from 'peepless'

/**
 * Starts counting for this page's project. Call once, from the entry's main.jsx
 * (never from code the prerender runs).
 *
 * @param {string} project - The project's slug
 * @param {{ base?: string, routes: readonly string[] }} options - Its path, and its page patterns
 */
export function startCounting(project, { base = '/', routes }) {
  if (optedOutHereOnly()) return
  start({
    project,
    host: 'mattblack.space',
    endpoint: '/boards/api/events',
    ignoreParam: 'mb-ignore',
    respectGPC: true,
    base,
    routes,
  })
}

/**
 * Whether this address asks not to be counted (?mb-ignore) in a browser that
 * can't remember it. peepless keeps the opt-out in localStorage, so with
 * storage blocked it would count anyway; here the address alone is enough, as
 * in assets/analytics.js. With storage it is left to peepless, which also
 * takes the parameter out of the address.
 */
export function optedOutHereOnly() {
  const asked = new URLSearchParams(window.location.search).get('mb-ignore')
  if (asked === null || asked === 'off') return false
  try {
    window.localStorage.setItem('peepless:ignore', '1')
    return window.localStorage.getItem('peepless:ignore') !== '1'
  } catch {
    return true
  }
}

/**
 * Counts a finished action for whichever project this page started.
 *
 * @param {string} event - Such as 'copied'
 * @param {string} [key] - Counts the event at most once per key per page load; never leaves the browser
 */
export function track(event, key) {
  send(event, key)
}
