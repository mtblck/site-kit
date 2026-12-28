/**
 * Checks a finished site before it ships. The portfolio serves it under
 * /skills/<slug>/ through a rewrite, so a file asked for anywhere else on
 * mattblack.space is the portfolio's to answer, and it doesn't have it. A
 * Vercel deploy runs only the build, so what would break a page has to fail here.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { cspFor, headersFor } from './headers.js'
import { metaOf } from './html.js'
import { ORIGIN } from './site.js'

const unquote = (text) => text.replace(/&quot;|&#x27;|&#39;/g, "'").replace(/&amp;/g, '&')

/** The files a stylesheet, or a style attribute, loads. */
const cssFiles = (css) => [
  ...[...css.matchAll(/url\(\s*['"]?([^'")]+)/g)].map(([, url]) => url),
  ...[...css.matchAll(/@import\s*['"]([^'"]+)/g)].map(([, url]) => url),
]

/** The files a page loads, and where it links to. The canonical link names the page rather than loading anything. */
function addresses(html) {
  const loads = []
  const links = []
  for (const [, tag, rest] of html.matchAll(/<(\w+)\b([^>]*)>/g)) {
    if (/\brel="canonical"/.test(rest)) continue
    for (const [, name, value] of rest.matchAll(/\s([\w-]+)="([^"]*)"/g)) {
      const attribute = name.toLowerCase()
      if (tag === 'a' && attribute === 'href') links.push(value)
      else if (['src', 'href', 'poster'].includes(attribute)) loads.push(value)
      else if (['srcset', 'imagesrcset'].includes(attribute)) loads.push(...value.split(/,\s+/).map((item) => item.trim().split(/\s/)[0]))
      else if (attribute === 'style') loads.push(...cssFiles(unquote(value)))
    }
  }
  return { loads: loads.filter((url) => !/^(data:|#)/.test(url)), links }
}

/** One message for each file that isn't under the site's path, or isn't in the build. */
const fileProblems = (urls, base, exists) =>
  urls.flatMap((url) => {
    const file = url.split(/[?#]/)[0]
    if (!file.startsWith(base)) return [`loads ${url} from outside ${base}`]
    return exists(file) ? [] : [`loads ${file}, which isn't in the build`]
  })

const linkProblems = (links, base, exists) =>
  links
    .map((link) => link.split(/[?#]/)[0])
    .filter((page) => page.startsWith(base) && !exists(page))
    .map((page) => `links to ${page}, which isn't in the build`)

const DATA = /\btype="application\/(?:ld\+)?json"/

/** What's wrong with one built page. `exists` says whether a path under the site's base is in dist/. */
export function pageProblems(html, { base, key, path }, exists) {
  const { loads, links } = addresses(html)
  const problems = [...fileProblems(loads, base, exists), ...linkProblems(links, base, exists)]

  const scripts = html.match(/<script\b[^>]*>/g) ?? []
  for (const tag of scripts) if (!/\bsrc=/.test(tag) && !DATA.test(tag)) problems.push(`has an inline script, which the CSP blocks: ${tag}`)
  // The theme has to be set before first paint, so its script can't wait for anything.
  if (scripts.filter((tag) => tag === `<script src="${base}theme.js">`).length !== 1) problems.push('needs theme.js once, as a plain blocking script')
  const analytics = scripts.findIndex((tag) => tag.includes(`src="${base}analytics.js"`))
  const app = scripts.findIndex((tag) => /\btype="module"/.test(tag))
  if (analytics === -1) problems.push("doesn't load analytics.js")
  if (app === -1) problems.push('has no script of its own')
  else if (app < analytics) problems.push("loads analytics.js after the page's own script")

  // The browser picks the page to show by this, and the build rendered it by its key.
  const shown = html.match(/<body\b[^>]*\bdata-page="([^"]*)"/)?.[1]
  if (shown !== key) problems.push(`has <body data-page="${shown ?? ''}">, expected "${key}"`)
  if (html.includes('<div id="root"></div>')) problems.push('has nothing rendered in it')

  const meta = metaOf(html)
  if (meta.url !== ORIGIN + path) problems.push(`has the canonical address ${meta.url}, expected ${ORIGIN}${path}`)
  if (!meta.title || !meta.description) problems.push('has no title or description')
  const image = meta.image?.replace(ORIGIN, '')
  if (!image?.startsWith(base) || !exists(image)) problems.push(`has a share picture that isn't in the build: ${meta.image}`)
  return problems
}

/** What's wrong with the not-found page: the files it loads and the pages it offers instead. */
export function notFoundProblems(html, base, exists) {
  const { loads, links } = addresses(html)
  return [...fileProblems(loads, base, exists), ...linkProblems(links, base, exists), ...(links.includes(base) ? [] : [`has no link back to ${base}`])]
}

/** Files a stylesheet loads that won't be there. One with no scheme or leading slash is beside the stylesheet. */
export const cssProblems = (css, base, exists) =>
  fileProblems(
    cssFiles(css).filter((url) => /^(?:\/|https?:)/.test(url)),
    base,
    exists,
  )

const NEEDED = ['x-content-type-options', 'referrer-policy', 'strict-transport-security']

/** What's missing from the site's vercel.json, on any of `pages`, the not-found page's address among them. */
export function hostingProblems(config, pages) {
  const problems = config.outputDirectory === 'dist' ? [] : ['vercel.json needs "outputDirectory": "dist"']
  for (const { path } of pages) {
    const headers = headersFor(config.headers, path)
    for (const key of NEEDED) if (!headers[key]) problems.push(`vercel.json sends no ${key} on ${path}`)
    const scripts = cspFor(config.headers, path, 'script-src')
    if (!scripts) problems.push(`vercel.json sends no Content-Security-Policy with a script-src on ${path}`)
    else if (/'unsafe-|\*|\bhttps?:(\s|$)/.test(scripts)) problems.push(`the CSP on ${path} lets in more than the site's own scripts: ${scripts}`)
  }
  return problems
}

export function checkSite(site) {
  const inDist = (path) => {
    const file = join(site.dist, decodeURIComponent(path))
    return existsSync(path.endsWith('/') ? join(file, 'index.html') : file)
  }
  const read = (file) => readFileSync(join(site.out, file), 'utf8')
  const styles = readdirSync(site.out, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith('.css'))
  const problems = [
    ...notFoundProblems(readFileSync(join(site.dist, '404.html'), 'utf8'), site.base, inDist).map((p) => `404.html ${p}`),
    ...site.pages.flatMap((page) => pageProblems(read(page.file), { ...page, base: site.base }, inDist).map((p) => `${page.file} ${p}`)),
    ...styles.flatMap((file) => cssProblems(read(file), site.base, inDist).map((p) => `${file} ${p}`)),
    ...hostingProblems(JSON.parse(readFileSync(join(site.root, 'vercel.json'), 'utf8')), [...site.pages, { path: `${site.base}an-unknown-page` }]),
  ]
  if (problems.length) throw new Error(problems.join('\n  '))
  console.log(`  Checked ${site.pages.length} pages: every file they load is in the build, under ${site.base}.`)
}
