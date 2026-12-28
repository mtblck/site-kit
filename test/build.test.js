import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cssProblems, hostingProblems, pageProblems } from '../build/check.js'
import { fontFaces } from '../build/fonts.js'
import { fillRoot, pageJsonLd, strictStyles, withJsonLd } from '../build/html.js'
import { packageDir } from '../build/licenses.js'
import { baseOf, fileOf, siteProblems } from '../build/site.js'

const base = baseOf('demo')
const config = { slug: 'demo', title: 'Demo', description: 'A demo.', repo: 'mtblck/demo' }
const pages = [
  { key: 'home', path: base },
  { key: 'skills', path: `${base}skills/` },
]
const yes = () => true

test('a site needs its config, its home page first, and an HTML file for each page', () => {
  assert.deepEqual(siteProblems(config, pages, yes), [])
  assert.equal(fileOf(`${base}skills/`, base), 'skills/index.html')
  const wrong = (c, p, exists = yes) => siteProblems(c, p, exists).join('\n')
  assert.match(wrong({ ...config, repo: '' }, pages), /no repo/)
  assert.match(wrong(config, pages.toReversed()), /must start with the "home" page/)
  assert.match(wrong(config, [...pages, pages[1]]), /same key twice[^]*same path twice/)
  assert.match(wrong(config, [...pages, { key: 'x', path: '/skills/other/x/' }]), /has to start with \/skills\/demo\//)
  assert.match(wrong(config, pages, (f) => f === 'index.html'), /needs skills\/index\.html/)
})

const page = ({ head = '', root = '<main></main>', body = '' } = {}) => `<html><head>
  <script src="${base}theme.js"></script><script src="${base}analytics.js" defer></script>
  <title>Skills · Demo</title><meta name="description" content="It&#39;s a &quot;demo&quot;" />
  <link rel="canonical" href="https://mattblack.space${base}" /><meta property="og:image" content="https://mattblack.space${base}og.png" />
  ${head}<script type="module" src="${base}assets/main.js"></script></head><body><div id="root">${root}</div>${body}</body></html>`
const at = { base, path: base }

test('a page that keeps to its own path passes, links out included', () => {
  const links = '<a href="/privacy">Privacy</a><a href="https://github.com/x">Source</a><a href="#main">Skip</a>'
  assert.deepEqual(pageProblems(page({ root: links }), at, yes), [])
})
test("a file from outside the site's path fails", () => {
  const problem = (options) => pageProblems(page(options), at, yes).join('\n')
  assert.match(problem({ head: '<link rel="stylesheet" href="/assets/x.css">' }), /loads \/assets\/x\.css from outside/)
  assert.match(problem({ root: '<img src="https://example.com/x.png">' }), /loads https:\/\/example\.com/)
  assert.match(problem({ root: '<video poster="/x.webp"></video>' }), /loads \/x\.webp/)
})
test('so do a dead link, an inline script, a missing script, an empty page and a wrong address', () => {
  const missing = (path) => !path.endsWith('gone/')
  assert.match(pageProblems(page({ root: `<a href="${base}gone/#x">x</a>` }), at, missing).join(), /gone\/, which isn't in the build/)
  assert.match(pageProblems(page({ body: '<script>1</script>' }), at, yes).join(), /inline script/)
  assert.match(pageProblems(page().replace(`${base}theme.js`, `${base}t.js`), at, yes).join(), /theme\.js 0 times/)
  assert.match(pageProblems(page({ root: '' }), at, yes).join(), /nothing rendered/)
  assert.match(pageProblems(page(), { base, path: `${base}skills/` }, yes).join(), /canonical address/)
  assert.match(pageProblems(page(), at, (path) => !path.endsWith('og.png')).join(), /share picture/)
})
test('a stylesheet may load what is beside it or under the path, and nothing else', () => {
  assert.deepEqual(cssProblems(`a{b:url(x.png)}a{b:url('${base}fonts/x.woff2')}a{b:url(data:image/png;base64,x)}a{b:url(#id)}`, base), [])
  assert.equal(cssProblems('a{b:url("/fonts/x.woff2")}a{b:url(https://x.com/y)}', base).length, 2)
})

const header = (key, value) => ({ key, value })
test('the hosting config needs the security headers, and a CSP without inline scripts', () => {
  const good = [
    header('Content-Security-Policy', "script-src 'self'"),
    header('X-Content-Type-Options', 'nosniff'),
    header('Referrer-Policy', 'strict-origin'),
    header('Strict-Transport-Security', 'max-age=1'),
  ]
  const hosting = (headers, source = '/(.*)') => hostingProblems({ outputDirectory: 'dist', headers: [{ source, headers }] }, { base })
  assert.deepEqual(hosting(good), [])
  assert.equal(hosting(good, '/elsewhere/(.*)').length, 4)
  assert.match(hosting([header('Content-Security-Policy', "script-src 'self' 'unsafe-inline'"), ...good.slice(1)]).join(), /inline scripts/)
})

test('markup goes in the empty root as it is', () => {
  assert.match(fillRoot('<div id="root"></div>', '<p>$& costs $1</p>'), /<p>\$& costs \$1<\/p>/)
  assert.throws(() => fillRoot('<div></div>', '<p></p>'), /no empty root/)
  assert.throws(() => fillRoot('<div id="root"></div>', ''), /nothing rendered/)
})
test('a page whose CSP blocks style attributes may not carry one', () => {
  const blocks = [{ source: '/(.*)', headers: [header('Content-Security-Policy', "style-src 'self'")] }]
  assert.equal(strictStyles(blocks, base), true)
  assert.equal(strictStyles([], base), false)
  assert.throws(() => fillRoot('<div id="root"></div>', '<p style="top:0">x</p>', { strict: true }), /style attribute/)
})
test('the overview is an application, and the other pages part of it', () => {
  const site = { ...config, base }
  const home = pageJsonLd(site, pages[0], page())
  assert.equal(home['@type'], 'SoftwareApplication')
  assert.deepEqual(home.sameAs, ['https://github.com/mtblck/demo'])
  const skills = pageJsonLd(site, pages[1], page())
  assert.equal(skills.description, `It's a "demo"`)
  assert.equal(skills.isPartOf['@id'], home['@id'])
  assert.equal(skills.breadcrumb.itemListElement[1].name, 'Skills')
  assert.match(withJsonLd('<head></head>', { name: '</script>' }), /\\u003c\/script>/)
})

test('a font package gives its latin faces, shown only when ready', () => {
  const css = readFileSync(new URL('../node_modules/@fontsource/ibm-plex-mono/400.css', import.meta.url), 'utf8')
  const faces = fontFaces(css)
  assert.equal(faces.length, 2)
  for (const { file, rule } of faces) {
    assert.match(file, /-latin(-ext)?-/)
    assert.match(rule, /font-display: optional/)
    assert.match(rule, /unicode-range: U\+/)
  }
})
test("a module's package is found, scoped and nested ones too", () => {
  assert.equal(packageDir('/s/node_modules/react/index.js'), '/s/node_modules/react')
  assert.equal(packageDir('/s/node_modules/a/node_modules/@b/c/x.js'), '/s/node_modules/a/node_modules/@b/c')
  assert.equal(packageDir('/s/src/main.jsx'), null)
})
