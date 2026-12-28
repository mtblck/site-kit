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
