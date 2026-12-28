/** Builds the demo site in test/demo/ from start to finish, then breaks it in the ways a build has to notice. */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSite } from '../build/build.js'
import { buildFonts } from '../build/fonts.js'
import { loadSite } from '../build/site.js'
import { serve } from '../verify/server.js'

const repo = fileURLToPath(new URL('..', import.meta.url))
const log = console.log
before(() => (console.log = () => {}))
after(() => {
  console.log = log
  rmSync(join(repo, '.demo'), { recursive: true, force: true })
})

/** A copy of the demo site with the kit installed in it, changed by `edit(read, write)` before it's built. */
async function demo(edit = () => {}) {
  mkdirSync(join(repo, '.demo'), { recursive: true })
  const root = mkdtempSync(join(repo, '.demo/'))
  cpSync(join(repo, 'test/demo'), root, { recursive: true })
  mkdirSync(join(root, 'node_modules/@fontsource'), { recursive: true })
  symlinkSync(repo, join(root, 'node_modules/site-kit'))
  for (const name of ['react', 'react-dom', '@fontsource/ibm-plex-mono']) symlinkSync(join(repo, 'node_modules', name), join(root, 'node_modules', name))
  const change = (file, from, to) => {
    const text = readFileSync(join(root, file), 'utf8')
    assert.ok(text.includes(from), `${file} has no ${from}`)
    writeFileSync(join(root, file), text.replace(from, to))
  }
  edit(change)
  const site = await loadSite(root)
  buildFonts({ ...site, root })
  return site
}

test('a site is built under its path, with its pages rendered and its licenses listed', async () => {
  const site = await demo()
  await buildSite(site)
  const read = (file) => readFileSync(join(site.dist, 'skills/demo', file), 'utf8')
  assert.match(read('index.html'), /<div id="root"><main><h1>Demo<\/h1>.*href="\/skills\/proofmark\/"/)
  assert.match(read('skills/index.html'), /"@type":"BreadcrumbList".*<h1>Demo skills<\/h1>/s)
  assert.ok(read('skills/index.html').indexOf('theme.js') < read('skills/index.html').indexOf('stylesheet'))
  assert.match(read('fonts/ibm-plex-mono-LICENSE.txt'), /SIL Open Font License/)
  const drawing = read('drawing.js')
  assert.match(drawing, /dataset\.drawing/)
  assert.doesNotMatch(drawing, /written by hand/)
  assert.match(drawing, /Demo drawing \| MIT/)
  const licenses = read('third-party-licenses.txt')
  for (const name of ['react', 'react-dom', 'scheduler', 'peepless', '@fontsource/ibm-plex-mono']) assert.match(licenses, new RegExp(`^${name} \\d`, 'm'))
  assert.equal(existsSync(join(site.root, 'node_modules/.site-kit')), false)

  const server = serve(site)
  await new Promise((done) => server.listen(0, done))
  const at = `http://localhost:${server.address().port}`
  const page = await fetch(`${at}/skills/demo/`)
  assert.equal(page.status, 200)
  assert.equal(page.headers.get('content-security-policy'), "default-src 'self'")
  const missing = await fetch(`${at}/skills/demo/nope`)
  assert.equal(missing.status, 404)
  assert.equal(missing.headers.get('content-type'), 'text/html')
  const html = await missing.text()
  assert.match(html, /<title>Not found · Demo &amp; co<\/title>[^]*noindex[^]*<body data-page="404">[^]*<h1>Not found<\/h1>/)
  assert.doesNotMatch(html, /canonical|og:|twitter:|description|ld\+json/)
  server.close()
})

const BREAKS = {
  'a page that names another': [(change) => change('skills/index.html', 'data-page="skills"', 'data-page="home"'), /skills\/index\.html has <body data-page="home">/],
  'a page without its script': [(change) => change('skills/index.html', '<script type="module" src="/src/main.jsx"></script>', ''), /no script of its own/],
  'a page without a component': [(change) => change('src/Pages.jsx', ', skills: Skills', ''), /src\/Pages\.jsx has no component for "skills"/],
  'a script it is to minify but never added': [(change) => change('site.config.js', "['drawing.js']", "['gone.js']"), /gone\.js/],
  'a site without a not-found page': [(change) => change('src/Pages.jsx', ', 404: Missing', ''), /no component for "404"/],
  'a not-found page with no way back': [(change) => change('src/Missing.jsx', '<Page title="Not found" />', '<h1>Not found</h1>'), /404\.html has no link back/],
  'a picture that was never added': [(change) => change('src/Page.jsx', '<h1>', '<img alt="" srcSet="/skills/demo/x.webp 2x" /><h1>'), /loads \/skills\/demo\/x\.webp, which isn't in the build/],
  'a style its CSP blocks': [(change) => change('src/Skills.jsx', '<Page', '<b style={{ top: 0 }} /> || <Page'), /the "skills" page: a style attribute/],
  'a style on the not-found page': [(change) => change('src/Missing.jsx', '<Page', '<b style={{ top: 0 }} /> || <Page'), /the "404" page: a style attribute/],
  'a not-found page with a dead link': [(change) => change('src/Missing.jsx', '<Page', '<a href="/skills/demo/gone/">x</a> || <Page'), /404\.html links to \/skills\/demo\/gone\//],
  'unknown addresses without the headers': [(change) => change('vercel.json', '"/(.*)"', '"/skills/demo/(skills/)?"'), /no x-content-type-options on \/skills\/demo\/an-unknown-page/],
}
for (const [what, [edit, message]] of Object.entries(BREAKS))
  test(`the build fails on ${what}`, async () => {
    await assert.rejects(async () => buildSite(await demo(edit)), message)
  })
