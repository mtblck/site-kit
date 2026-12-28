import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { startCounting } from './count.js'

/**
 * Starts a standalone page's app in #root. The page was prerendered at build
 * time (build/build.js), so this hydrates that markup. The dev server
 * sends an empty root, which renders afresh, and so does a page that is
 * `asBuilt: false`: one whose address asks for something else than was built.
 */
export function boot(app, { asBuilt = true } = {}) {
  const root = document.getElementById('root')
  const page = <StrictMode>{app}</StrictMode>
  if (root.hasChildNodes() && asBuilt) return hydrateRoot(root, page)
  root.replaceChildren()
  const fresh = createRoot(root)
  fresh.render(page)
  return fresh
}

/**
 * Starts a skill site's page. Every page of the site loads the same script, and
 * its <body data-page> says which one it is: a key in the site's src/pages.json
 * and its PAGE_COMPONENTS. Page views are counted by the paths in `pages`.
 */
export function bootSkillSite(slug, pages, components) {
  startCounting(slug, { base: `/skills/${slug}/`, routes: pages.map((p) => p.path) })
  const Page = components[document.body.dataset.page]
  if (!Page) throw new Error(`no component for <body data-page="${document.body.dataset.page}">`)
  boot(<Page />)
}
