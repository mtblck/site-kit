/** The browser checks, each run on a small page that works and on ones that don't. Needs a browser: CHROME_PATH, or Playwright's own. */
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'
import { copyFails, loopPlays, tipButtonOpens } from '../verify/parts.js'
import { axeFor, pathsToCheck } from '../verify/index.js'

const executablePath = process.env.CHROME_PATH ?? chromium.executablePath()
const options = { skip: existsSync(executablePath) ? false : 'no browser here; set CHROME_PATH' }
let browser, server, base, html
before(async () => {
  if (options.skip) return
  browser = await chromium.launch({ executablePath })
  server = createServer((request, response) => response.setHeader('content-type', 'text/html').end(html[request.url] ?? ''))
  await new Promise((done) => server.listen(0, done))
  base = `http://localhost:${server.address().port}`
})
after(async () => {
  await browser?.close()
  server?.close()
})

/** What a check says about a site of these pages: a path to its markup. */
async function says(check, pages, site = {}) {
  html = pages
  const said = []
  const say = (kind) => (message) => said.push(`${kind}: ${message}`)
  const newContext = (settings) => browser.newContext(settings)
  const kit = { newContext, base, site: { base: '/', repo: 'mtblck/demo', ...site }, paths: Object.keys(pages), ok: say('ok'), skip: say('skip'), fail: say('fail') }
  await check(kit)
  return said.join('\n')
}

const copyPage = ({ button = 'Copy failed', status = '' }) => `
  <div><button onclick="navigator.clipboard.writeText('x').catch(() => { this.textContent = '${button}'; this.nextElementSibling.textContent = '${status}' })">Copy</button>
  <span role="status" style="${status.includes('hidden') ? 'position:absolute;width:1px;height:1px;overflow:hidden' : ''}"></span></div>`

test('a failed copy has to show, on the button or beside it', options, async () => {
  assert.match(await says(copyFails, { '/': '', '/copy/': copyPage({}) }), /^ok/)
  assert.match(await says(copyFails, { '/': copyPage({ button: 'Copy', status: 'Copy failed' }) }), /^ok/)
  assert.match(await says(copyFails, { '/': copyPage({ button: 'Copy', status: 'Copy failed, hidden' }) }), /^fail: a copy that fails doesn't show it/)
  assert.match(await says(copyFails, { '/': '' }), /^skip/)
})

/** A loop like the kit's. Each `break` takes one behavior away. */
const loopPage = (broken) => `
  <figure style="margin:0"><video loop muted width="300" height="200"></video><button>Pause the loop</button></figure><div style="height:4000px"></div>
  <script>
    const broken = '${broken}', video = document.querySelector('video'), button = document.querySelector('button')
    let wanted = broken === 'still' || !matchMedia('(prefers-reduced-motion: reduce)').matches, seen = false, paused = true
    // It has no file to play, so what it was told stands in for it.
    Object.defineProperty(video, 'paused', { get: () => paused })
    const settle = () => {
      paused = !(broken !== 'start' && wanted && (seen || broken === 'away'))
      button.textContent = wanted ? 'Pause the loop' : 'Play the loop'
    }
    button.onclick = () => { wanted = !wanted; settle() }
    new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (broken === 'button') wanted = true; settle() }).observe(video)
  </script>`

const LOOPS = {
  nothing: /^ok/,
  start: /^fail: the loop doesn't play on screen/,
  still: /^fail: the loop plays by itself with reduced motion$/,
  away: /^fail: the loop keeps playing off screen/,
  button: /^fail: the loop forgets its button/,
}
for (const [broken, said] of Object.entries(LOOPS))
  test(`the loop check, with ${broken} broken`, options, async (t) => {
    const result = await says(loopPlays, { '/': '', '/loop/': loopPage(broken) })
    if (result.includes("can't play MP4s")) return t.skip('this browser has no H.264')
    assert.match(result, said)
  })

test('the tip button has to open a menu with both links', options, async () => {
  const menu = (links) => `<button popovertarget="tip">Support</button><div id="tip" popover>${links.map((href) => `<a href="${href}">x</a>`).join('')}</div>`
  const both = ['https://ko-fi.com/mtblck', 'https://github.com/mtblck/demo']
  const site = { stars: {} }
  assert.match(await says(tipButtonOpens, { '/': menu(both) }, site), /^ok/)
  assert.match(await says(tipButtonOpens, { '/': menu(both.slice(0, 1)) }, site), /^fail: the tip menu has no link to https:\/\/github\.com\/mtblck\/demo/)
  assert.match(await says(tipButtonOpens, { '/': '' }, site), /^fail: the overview has no tip button/)
  assert.match(await says(tipButtonOpens, { '/': '' }), /^skip/)
})

const SITE = { base: '/', pages: [{ key: 'home', path: '/' }, { key: 'a/one', path: '/a/one/' }, { key: 'a/two', path: '/a/two/' }] }

test('a site can say which pages to open, but not none', () => {
  assert.equal(pathsToCheck(SITE).length, 4)
  const sample = pathsToCheck({ ...SITE, verify: { pages: (page, i, pages) => i === 0 || page === pages[1] } })
  assert.deepEqual(sample.slice(0, 2), ['/', '/a/one/'])
  assert.equal(sample.length, 3)
  assert.throws(() => pathsToCheck({ ...SITE, verify: { pages: () => false } }), /leaves no page/)
})

test('axe skips the pictures, and a known problem on its own page only', options, async () => {
  html = { '/': '<html lang="en"><title>x</title><main><h1>x</h1><div class="art"><button></button></div></main></html>' }
  const page = await (await browser.newContext()).newPage()
  await page.goto(base)
  const found = async (settings, path) => (await axeFor(page, { ...SITE, verify: settings }, path).analyze()).violations.map(({ id }) => id)
  assert.deepEqual(await found(undefined, '/'), ['button-name'])
  assert.deepEqual(await found({ pictures: ['.art'] }, '/'), [])
  assert.deepEqual(await found({ known: { home: ['button-name'] } }, '/'), [])
  assert.deepEqual(await found({ known: { home: ['button-name'] } }, '/a/one/'), ['button-name'])
})
