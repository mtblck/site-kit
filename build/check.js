/**
 * Checks a finished site before it ships. The portfolio serves it under
 * /skills/<slug>/ through a rewrite, so a file asked for anywhere else on
 * mattblack.space is the portfolio's to answer, and it doesn't have it.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { metaOf } from './html.js'
import { ORIGIN } from './site.js'

/** The addresses in a page's src, href and poster attributes. The canonical link names the page rather than loading anything. */
const addresses = (html) =>
  [...html.matchAll(/<(\w+)\b([^>]*)>/g)]
    .filter(([, , rest]) => !/\brel="canonical"/.test(rest))
    .flatMap(([, tag, rest]) => [...rest.matchAll(/\s(?:src|href|poster)="([^"]*)"/g)].map(([, url]) => ({ tag, url })))

const SCRIPTS = ['theme.js', 'analytics.js']
const DATA = /\btype="application\/(?:ld\+)?json"/

/** What's wrong with one built page. `exists` says whether a path under the site's base is in dist/. */
export function pageProblems(html, { base, path }, exists) {
  const problems = []
  for (const tag of html.match(/<script\b[^>]*>/g) ?? [])
    if (!/\bsrc=/.test(tag) && !DATA.test(tag)) problems.push(`has an inline script, which the CSP blocks: ${tag}`)

  for (const { tag, url } of addresses(html)) {
    const file = url.split(/[?#]/)[0]
    if (file.startsWith(base)) {
      if (!exists(file)) problems.push(`points to ${file}, which isn't in the build`)
    } else if (tag !== 'a' && !url.startsWith('data:')) problems.push(`loads ${url} from outside ${base}`)
  }

  const meta = metaOf(html)
  if (meta.url !== ORIGIN + path) problems.push(`has the canonical address ${meta.url}, expected ${ORIGIN}${path}`)
  if (!meta.title || !meta.description) problems.push('has no title or description')
  const image = meta.image?.replace(ORIGIN, '')
  if (!image?.startsWith(base) || !exists(image)) problems.push(`has a share picture that isn't in the build: ${meta.image}`)

  for (const script of SCRIPTS) {
    const count = html.split(`src="${base}${script}"`).length - 1
    if (count !== 1) problems.push(`loads ${script} ${count} times, expected once`)
  }
  const app = html.search(/<script\b[^>]*\btype="module"/)
  if (app !== -1 && app < html.indexOf(`${base}analytics.js`)) problems.push("loads analytics.js after the page's own script")
  if (html.includes('<div id="root"></div>')) problems.push('has nothing rendered in it')
  return problems
}

/** Files a stylesheet loads from outside the site. */
export const cssProblems = (css, base) =>
  [...css.matchAll(/url\(\s*['"]?([^'")]+)/g)]
    .map(([, url]) => url)
    // An address with no scheme and no leading slash is beside the stylesheet; #id and data: load nothing.
    .filter((url) => /^(?:\/|https?:)/.test(url) && !url.startsWith(base))
    .map((url) => `loads ${url} from outside ${base}`)

/** What's missing from the site's vercel.json. */
export function hostingProblems(config, site) {
  const problems = []
  const blocks = (path) => (config.headers ?? []).filter((b) => new RegExp(`^${b.source}$`).test(path)).flatMap((b) => b.headers)
  const headers = Object.fromEntries(blocks(site.base).map((h) => [h.key.toLowerCase(), h.value]))
  for (const key of ['content-security-policy', 'x-content-type-options', 'referrer-policy', 'strict-transport-security'])
    if (!headers[key]) problems.push(`vercel.json sends no ${key} on ${site.base}`)
  if (/script-src[^;]*'unsafe-/.test(headers['content-security-policy'] ?? '')) problems.push('the CSP allows inline scripts')
  if (config.outputDirectory !== 'dist') problems.push('vercel.json needs "outputDirectory": "dist"')
  return problems
}

export function checkSite(site) {
  const inDist = (path) => {
    const file = join(site.dist, decodeURIComponent(path))
    return existsSync(path.endsWith('/') ? join(file, 'index.html') : file)
  }
  const files = readdirSync(site.out, { recursive: true }).map(String)
  const problems = [
    ...site.pages.flatMap(({ file, path }) =>
      pageProblems(readFileSync(join(site.out, file), 'utf8'), { base: site.base, path }, inDist).map((p) => `${file} ${p}`),
    ),
    ...files.filter((f) => f.endsWith('.css')).flatMap((f) => cssProblems(readFileSync(join(site.out, f), 'utf8'), site.base).map((p) => `${f} ${p}`)),
    ...hostingProblems(JSON.parse(readFileSync(join(site.root, 'vercel.json'), 'utf8')), site),
  ]
  if (problems.length) throw new Error(problems.join('\n  '))
  console.log(`  Checked ${site.pages.length} pages: every file they load is under ${site.base}.`)
}
