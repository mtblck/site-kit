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
  ${head}<script type="module" src="${base}assets/main.js"></script></head><body data-page="home"><div id="root">${root}</div>${body}</body></html>`
const at = { base, key: 'home', path: base }

test('a page that keeps to its own path passes, links out included', () => {
  const links = '<a href="/privacy">Privacy</a><a href="https://github.com/x">Source</a><a href="#main">Skip</a>'
  assert.deepEqual(pageProblems(page({ root: links }), at, yes), [])
})
const problem = (html, exists = yes) => pageProblems(html, at, exists).join('\n')

test("a file from outside the site's path fails, wherever the page asks for it", () => {
  assert.match(problem(page({ head: '<link rel="stylesheet" href="/assets/x.css">' })), /loads \/assets\/x\.css from outside/)
  assert.match(problem(page({ root: '<img src="https://example.com/x.png">' })), /loads https:\/\/example\.com/)
  assert.match(problem(page({ root: '<video poster="/x.webp"></video>' })), /loads \/x\.webp/)
  assert.match(problem(page({ root: `<img srcSet="${base}a.webp 640w, /b.webp 800w">` })), /^loads \/b\.webp from outside/)
  assert.match(problem(page({ root: '<p style="background:url(&quot;/y.png&quot;)">x</p>' })), /loads \/y\.png/)
})
test("and so does one that isn't in the build", () => {
  const all = (...gone) => (path) => !gone.some((name) => path.endsWith(name))
  assert.match(problem(page({ root: `<img srcset="${base}a.webp 640w, ${base}b.webp 800w">` }), all('b.webp')), /^loads \/skills\/demo\/b\.webp, which isn't/)
  assert.match(problem(page({ root: `<a href="${base}gone/#x">x</a>` }), all('gone/')), /links to .*gone\//)
  assert.match(problem(page(), all('og.png')), /share picture/)
})
test("a page the browser couldn't start, or would start as another, fails", () => {
  assert.match(problem(page({ body: '<script>1</script>' })), /inline script/)
  assert.match(problem(page({ root: '' })), /nothing rendered/)
  assert.match(problem(page().replace(/<script type="module".*?<\/script>/, '')), /no script of its own/)
  assert.match(problem(page().replace('data-page="home"', 'data-page="skills"')), /data-page="skills">, expected "home"/)
  assert.match(problem(page().replace('theme.js"', 'theme.js" defer')), /plain blocking script/)
  assert.match(problem(page().replace('analytics.js', 'a.js')), /doesn't load analytics/)
  assert.match(problem(page().replace(/<link rel="canonical"[^>]*>/, '')), /canonical address/)
})
test('a stylesheet may load what is beside it or in the build under the path, and nothing else', () => {
  assert.deepEqual(cssProblems(`a{b:url(x.png)}a{b:url('${base}fonts/x.woff2')}a{b:url(data:image/png;base64,x)}a{b:url(#id)}`, base, yes), [])
  assert.equal(cssProblems('@import "https://x.com/z.css";a{b:url("/fonts/x.woff2")}a{b:url(https://x.com/y)}', base, yes).length, 3)
  assert.match(cssProblems(`a{b:url(${base}nope.png)}`, base, () => false).join(), /isn't in the build/)
})

const header = (key, value) => ({ key, value })
test('every page needs the security headers, and a CSP that keeps scripts to the site', () => {
  const rest = [header('X-Content-Type-Options', 'nosniff'), header('Referrer-Policy', 'strict-origin'), header('Strict-Transport-Security', 'max-age=1')]
  const hosting = (csp, source = '/(.*)') =>
    hostingProblems({ outputDirectory: 'dist', headers: [{ source, headers: [header('Content-Security-Policy', csp), ...rest] }] }, pages)
  assert.deepEqual(hosting("script-src 'self'"), [])
  assert.deepEqual(hosting("default-src 'self'; style-src 'self' 'unsafe-inline'"), [])
  assert.equal(hosting("script-src 'self'", base).length, 4)
  for (const loose of ["script-src 'self' 'unsafe-inline'", "default-src * 'unsafe-inline'", 'script-src https:']) assert.equal(hosting(loose).length, 2, loose)
  assert.match(hosting("img-src 'self'").join(), /no Content-Security-Policy with a script-src/)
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
  assert.equal(strictStyles([{ source: '/(.*)', headers: [header('Content-Security-Policy', "default-src 'self'")] }], base), true)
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
