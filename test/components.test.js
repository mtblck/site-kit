import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

// The components are JSX, which Vite turns into something Node can import.
const vite = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, ws: false } })
after(() => vite.close())
const kit = await vite.ssrLoadModule('/index.js')
const { default: sites } = await import('../sites.json', { with: { type: 'json' } })
const html = (component, props) => renderToStaticMarkup(h(component, props))

test('a footer links to every other site, and not to its own', () => {
  const footer = html(kit.AlsoBy, { slug: 'proofmark' })
  for (const { slug, href } of sites) assert.equal(footer.includes(`href="${href}"`), slug !== 'proofmark', slug)
})
test('each site is listed once, at its own path', () => {
  assert.equal(new Set(sites.map((s) => s.slug)).size, sites.length)
  for (const { slug, href } of sites) assert.equal(href, `/skills/${slug}/`)
})
test('the current page is marked in a list of pages', () => {
  const pages = [
    { key: 'home', path: '/a/', label: 'Overview' },
    { key: 'b', path: '/a/b/', label: 'B' },
  ]
  assert.match(html(kit.PageLinks, { pages, current: 'b' }), /href="\/a\/b\/" aria-current="page"/)
  assert.doesNotMatch(html(kit.PageLinks, { pages }), /aria-current/)
})
test('a command panel says what its button does and has a place to say what happened', () => {
  const panel = html(kit.CommandPanel, { code: 'npm test', label: 'Copy the command' })
  assert.match(panel, /aria-label="Copy the command"/)
  assert.match(panel, /role="status"/)
})
test('the theme switch names the theme it switches to', () => {
  assert.match(html(kit.ThemeToggle, { theme: 'dark' }), /aria-label="Use light theme"/)
  assert.match(html(kit.ThemeToggle, { theme: 'light' }), /aria-label="Use dark theme"/)
})

test('?mb-ignore stops the count even where the browser blocks storage', async () => {
  const { optedOutHereOnly } = await vite.ssrLoadModule('/components/count.js')
  const kept = new Map()
  const works = { setItem: (k, v) => kept.set(k, v), getItem: (k) => kept.get(k) ?? null }
  const blocked = { get localStorage() { throw new Error('blocked') } }
  const visit = (search, browser) => {
    globalThis.window = Object.defineProperties({ location: { search } }, Object.getOwnPropertyDescriptors(browser))
    return optedOutHereOnly()
  }
  try {
    assert.equal(visit('?mb-ignore', blocked), true)
    assert.equal(visit('?mb-ignore=off', blocked), false)
    assert.equal(visit('', blocked), false)
    // With storage, peepless remembers the opt-out itself.
    assert.equal(visit('?mb-ignore', { localStorage: works }), false)
    assert.equal(kept.get('peepless:ignore'), '1')
    // A browser that drops what is stored.
    assert.equal(visit('?mb-ignore', { localStorage: { ...works, getItem: () => null } }), true)
  } finally {
    delete globalThis.window
  }
})
