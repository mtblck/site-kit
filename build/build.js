/** Builds a site into dist/skills/<slug>/, with every page's markup already in its HTML. */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'
import { checkSite } from './check.js'
import { fillRoot, pageJsonLd, strictStyles, withJsonLd } from './html.js'
import { buildLicenses } from './licenses.js'
import { buildStars } from './stars.js'
import { clientConfig, serverConfig } from './vite.js'

export async function buildSite(site) {
  await buildStars(site)
  rmSync(site.dist, { recursive: true, force: true })
  const result = await build(clientConfig(site))
  await prerender(site)
  buildLicenses(site, [result].flat().flatMap(({ output }) => output.flatMap((chunk) => chunk.moduleIds ?? [])))
  checkSite(site)
}

async function prerender(site) {
  // In node_modules, so what's left to Node (React) resolves from the site.
  const out = join(site.root, 'node_modules/.site-kit')
  await build(serverConfig(site, out))
  const { render } = await import(`${pathToFileURL(join(out, 'server.js')).href}?${Date.now()}`)
  const headers = JSON.parse(readFileSync(join(site.root, 'vercel.json'), 'utf8')).headers ?? []
  for (const page of site.pages) {
    const file = join(site.out, page.file)
    const html = readFileSync(file, 'utf8')
    try {
      writeFileSync(file, fillRoot(withJsonLd(html, pageJsonLd(site, page, html)), render(page.key), { strict: strictStyles(headers, page.path) }))
    } catch (error) {
      throw new Error(`the "${page.key}" page: ${error.message}`, { cause: error })
    }
  }
  rmSync(out, { recursive: true, force: true })
  console.log(`  Prerendered ${site.pages.length} pages.`)
}
