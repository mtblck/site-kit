/**
 * A site as the build steps see it: its site.config.js and src/pages.json,
 * checked, with each page's place in the site worked out.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const ORIGIN = 'https://mattblack.space'

/** The author, as the pages' JSON-LD names him. */
export const AUTHOR = {
  '@type': 'Person',
  name: 'Matt Black',
  url: `${ORIGIN}/`,
}

/** The path a skill's site lives under, on mattblack.space and in dist/. */
export const baseOf = (slug) => `/skills/${slug}/`

/** What's wrong with a site's config and pages, as a list of messages. `exists` says whether a file is in the site. */
export function siteProblems(config, pages, exists) {
  const problems = []
  for (const key of ['slug', 'title', 'description', 'repo']) if (!config[key]) problems.push(`site.config.js has no ${key}`)
  const base = baseOf(config.slug)
  if (pages[0]?.key !== 'home' || pages[0]?.path !== base) problems.push(`src/pages.json must start with the "home" page at ${base}`)
  for (const field of ['key', 'path']) {
    const values = pages.map((p) => p[field])
    if (new Set(values).size !== values.length) problems.push(`src/pages.json has the same ${field} twice`)
  }
  for (const { key, path } of pages) {
    if (!path.startsWith(base) || !path.endsWith('/')) problems.push(`the "${key}" page's path has to start with ${base} and end with a slash: ${path}`)
    else if (!exists(fileOf(path, base))) problems.push(`the "${key}" page needs ${fileOf(path, base)}`)
  }
  return problems
}

/** The HTML file a page is built from: its path inside the site. */
export const fileOf = (path, base) => `${path.slice(base.length)}index.html`

/** Reads the site in `root`, or throws with everything that's wrong with it. */
export async function loadSite(root = process.cwd()) {
  const { default: config } = await import(pathToFileURL(join(root, 'site.config.js')).href)
  const pages = JSON.parse(readFileSync(join(root, 'src/pages.json'), 'utf8'))
  const problems = siteProblems(config, pages, (file) => existsSync(join(root, file)))
  if (problems.length) throw new Error(problems.join('\n  '))
  const base = baseOf(config.slug)
  return {
    ...config,
    root,
    base,
    dist: join(root, 'dist'),
    // Built under the path it's served at, so dist/ is the site as Vercel serves it.
    out: join(root, 'dist', base),
    pages: pages.map((p) => ({ ...p, file: fileOf(p.path, base) })),
  }
}
