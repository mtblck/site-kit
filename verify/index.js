/**
 * Browser checks on a built site: `site-kit build && site-kit verify`. Every
 * page is opened in each theme, on a phone and a desktop. A console error, a
 * request that fails or leaves the site's path, a WCAG 2.2 AA problem axe finds
 * or sideways scroll at 320 px fails the run. So does the shared menu, theme
 * switch, copy button, tip button or video loop not doing its job.
 *
 * A site adds its own with a verify.js beside site.config.js, whose default
 * export is called with { newContext, base, site, ok, skip, fail }. Set CHROME_PATH to
 * use an installed Chrome, and VERIFY_PORT to pick the port.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { AxeBuilder } from '@axe-core/playwright'
import { chromium } from 'playwright'
import { copyFails, loopPlays, menuCloses, missingPage, themeSwitches, tipButtonOpens } from './parts.js'
import { MISSING, serve } from './server.js'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } }

/** Reports everything a page does wrong by itself. The visit counter doesn't run here, so it gets the empty answer it expects. */
async function watch(context, site, base, fail) {
  await context.route('**/boards/api/**', (route) => route.fulfill({ status: 204 }))
  context.on('page', (page) => {
    // Asked for on purpose, to see the not-found page.
    const missing = (url) => url.endsWith(`/${MISSING}`)
    const expected = (m) => m.text().startsWith('Failed to load resource') && missing(m.location().url)
    page.on('console', (m) => m.type() === 'error' && !expected(m) && fail(`console on ${page.url()}: ${m.text()}`))
    page.on('pageerror', (e) => fail(`error on ${page.url()}: ${e.message}`))
    page.on('request', (request) => {
      const url = new URL(request.url())
      if (url.protocol === 'data:' || url.protocol === 'blob:' || url.pathname.startsWith('/boards/api/')) return
      if (url.origin !== base || !url.pathname.startsWith(site.base)) fail(`${page.url()} loads ${request.url()}, outside ${site.base}`)
    })
    page.on('response', (r) => r.status() >= 400 && !missing(r.url()) && fail(`${page.url()} got a ${r.status()} for ${r.url()}`))
  })
}

/** The addresses to open: the site's pages, or the config's sample of them, and one it doesn't have. */
export function pathsToCheck(site) {
  const pages = site.pages.filter(site.verify?.pages ?? (() => true))
  if (!pages.length) throw new Error('verify.pages in site.config.js leaves no page to check')
  return [...pages.map((page) => page.path), site.base + MISSING]
}

/** Axe for one page, less what the config says to leave out. */
export function axeFor(page, site, path) {
  const axe = new AxeBuilder({ page }).withTags(TAGS)
  for (const selector of site.verify?.pictures ?? []) axe.exclude(selector)
  const known = site.verify?.known?.[site.pages.find((p) => p.path === path)?.key]
  return known ? axe.disableRules(known) : axe
}

async function audit({ newContext, base, site, paths, ok, fail }, theme, size) {
  const context = await newContext({ viewport: SIZES[size], reducedMotion: 'reduce' })
  // Guarded: this also runs on the blank page a tab starts with, which has no storage.
  await context.addInitScript((t) => {
    try {
      localStorage.setItem('mb-theme', t)
    } catch {
      /* not this page */
    }
  }, theme)
  const page = await context.newPage()
  for (const path of paths) {
    await page.goto(base + path, { waitUntil: 'networkidle' })
    const applied = await page.getAttribute('html', 'data-theme')
    if (applied !== theme) fail(`${path} shows the ${applied} theme when ${theme} is chosen`)
    const { violations } = await axeFor(page, site, path).analyze()
    const what = violations.map((v) => `${v.id} (${v.nodes.map((n) => n.target.join(' ')).join('; ')})`)
    if (what.length) fail(`axe on ${path}, ${theme}, ${size}: ${what.join(', ')}`)
    else ok(`${path}, ${theme}, ${size}: no WCAG 2.2 AA problems`)
  }
  await context.close()
}

async function reflow({ newContext, base, paths, ok, fail }) {
  const context = await newContext({ viewport: { width: 320, height: 800 } })
  const page = await context.newPage()
  for (const path of paths) {
    await page.goto(base + path, { waitUntil: 'networkidle' })
    const wide = await page.evaluate(() => document.documentElement.scrollWidth)
    if (wide > 320) fail(`${path} is ${wide}px wide on a 320px screen`)
    else ok(`${path} fits 320px`)
  }
  await context.close()
}

export async function verify(site) {
  if (![join(site.out, 'index.html'), join(site.dist, '404.html')].every(existsSync)) throw new Error('no finished build in dist/: run `site-kit build` first')
  const paths = pathsToCheck(site)
  const server = serve(site)
  const port = Number(process.env.VERIFY_PORT) || 4174
  await new Promise((done, failed) => server.once('error', failed).listen(port, done))
  const base = `http://localhost:${port}`
  const fails = []
  const fail = (message) => fails.push(message)
  const ok = (message) => console.log(`  ok  ${message}`)
  const skip = (message) => console.log(`  --  ${message}`)
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
  const newContext = async (options) => {
    const context = await browser.newContext(options)
    await watch(context, site, base, fail)
    return context
  }
  const kit = { paths, browser, newContext, base, site, ok, skip, fail }
  try {
    for (const theme of site.themes ?? ['dark', 'light']) await Promise.all(Object.keys(SIZES).map((size) => audit(kit, theme, size)))
    await reflow(kit)
    await menuCloses(kit)
    await Promise.all([copyFails(kit), missingPage(kit), tipButtonOpens(kit), ...(site.themes ? [] : [themeSwitches(kit)])])
    await loopPlays(kit)
    const own = join(site.root, 'verify.js')
    if (existsSync(own)) await (await import(pathToFileURL(own).href)).default(kit)
  } finally {
    await browser.close()
    server.close()
  }
  if (fails.length) throw new Error([...new Set(fails)].join('\n  '))
  console.log('\n  All checks passed.')
}
