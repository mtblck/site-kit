/** Builds a site into dist/skills/<slug>/, with every page's markup already in its HTML. */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build, minifySync } from 'vite'
import { checkSite } from './check.js'
import { NOT_FOUND, fillRoot, notFoundPage, pageJsonLd, strictStyles, withJsonLd } from './html.js'
import { buildLicenses } from './licenses.js'
import { buildStars } from './stars.js'
import { clientConfig, serverConfig } from './vite.js'

export async function buildSite(site) {
  await buildStars(site)
  rmSync(site.dist, { recursive: true, force: true })
  const result = await build(clientConfig(site))
  minifyPublic(site)
  await prerender(site)
  buildLicenses(site, [result].flat().flatMap(({ output }) => output.flatMap((chunk) => chunk.moduleIds ?? [])))
  checkSite(site)
}

/** Shortens the config's `minify` scripts, which Vite copies from public/ as they are. */
function minifyPublic(site) {
  for (const name of site.minify ?? []) {
    const file = join(site.out, name)
    const source = readFileSync(file, 'utf8')
    const { code, errors } = minifySync(name, source, { codegen: { legalComments: 'inline' } })
    if (errors.length) throw new Error(`${name}: ${errors.map((e) => e.message).join('; ')}`)
    writeFileSync(file, code)
    console.log(`  Minified ${name}: ${source.length} to ${code.length} characters.`)
  }
}

async function prerender(site) {
  // In node_modules, so what's left to Node (React) resolves from the site.
  const out = join(site.root, 'node_modules/.site-kit')
  await build(serverConfig(site, out))
  const { render } = await import(`${pathToFileURL(join(out, 'server.js')).href}?${Date.now()}`)
  const headers = JSON.parse(readFileSync(join(site.root, 'vercel.json'), 'utf8')).headers ?? []
  const named = (key, make) => {
    try {
      return make()
    } catch (error) {
      throw new Error(`the "${key}" page: ${error.message}`, { cause: error })
    }
  }
  // Read before the overview is filled in. Vercel answers any unknown address with this file.
  const missing = notFoundPage(readFileSync(join(site.out, 'index.html'), 'utf8'))
  const strict = strictStyles(headers, site.base + NOT_FOUND)
  writeFileSync(join(site.dist, '404.html'), named(NOT_FOUND, () => fillRoot(missing, render(NOT_FOUND), { strict })))
  for (const page of site.pages) {
    const file = join(site.out, page.file)
    const html = readFileSync(file, 'utf8')
    const strict = strictStyles(headers, page.path)
    writeFileSync(file, named(page.key, () => fillRoot(withJsonLd(html, pageJsonLd(site, page, html)), render(page.key), { strict })))
  }
  rmSync(out, { recursive: true, force: true })
  console.log(`  Prerendered ${site.pages.length} pages and the not-found page.`)
}
