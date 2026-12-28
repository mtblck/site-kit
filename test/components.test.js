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

test('?mb-ignore stops the count even where the browser blocks storage', async (t) => {
  const sent = []
  const listen = { addEventListener() {}, removeEventListener() {} }
  const blocked = { get() { throw new Error('blocked') } }
  const visit = (search) => {
    const location = new URL(`https://mattblack.space/tools/x/${search}`)
    const fakes = {
      window: Object.defineProperties({ location, ...listen }, { localStorage: blocked, sessionStorage: blocked }),
      location,
      document: { ...listen, referrer: '', visibilityState: 'visible', prerendering: false },
      history: { state: null, pushState() {}, replaceState() {} },
      ...listen,
      navigator: { sendBeacon: (_, body) => sent.push(body) },
    }
    for (const [name, value] of Object.entries(fakes)) Object.defineProperty(globalThis, name, { value, configurable: true })
    startCounting('x', { base: '/tools/x', routes: ['/'] })
  }
  const { startCounting } = await vite.ssrLoadModule('/components/count.js')
  const before = Object.getOwnPropertyDescriptors(globalThis)
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  try {
    visit('?mb-ignore')
    assert.equal(sent.length, 0)
    // The same browser without it is counted, so the zero above means something.
    visit('')
    assert.equal(sent.length, 1)
  } finally {
    for (const name of ['window', 'location', 'document', 'history', 'navigator', ...Object.keys(listen)]) {
      delete globalThis[name]
      if (before[name]) Object.defineProperty(globalThis, name, before[name])
    }
  }
})
