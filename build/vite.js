/** The Vite config every site builds with. `vite` in site.config.js is merged over it. */
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { mergeConfig } from 'vite'

const ASSETS = fileURLToPath(new URL('../assets/', import.meta.url))
const SCRIPTS = ['theme.js', 'analytics.js']

/**
 * The two scripts every page loads: theme.js, a blocking one that sets the
 * theme before first paint, and analytics.js, ahead of the page's own script,
 * which takes ?mb-ignore out of the address once peepless has read it. Added
 * here so a new page can't miss them.
 */
function pageScripts(site) {
  let building = false
  return {
    name: 'site-kit-scripts',
    transformIndexHtml: () => [
      { tag: 'script', attrs: { src: `${site.base}theme.js` }, injectTo: 'head-prepend' },
      { tag: 'script', attrs: { src: `${site.base}analytics.js`, defer: true }, injectTo: 'head-prepend' },
    ],
    configureServer(server) {
      for (const file of SCRIPTS)
        server.middlewares.use(`${site.base}${file}`, (_, res) => {
          res.setHeader('Content-Type', 'text/javascript')
          res.end(readFileSync(join(ASSETS, file)))
        })
    },
    configResolved(config) {
      building = config.command === 'build'
    },
    closeBundle() {
      // It also runs when the dev server stops, which has nothing to write.
      if (!building) return
      mkdirSync(site.out, { recursive: true })
      for (const file of SCRIPTS) copyFileSync(join(ASSETS, file), join(site.out, file))
    },
  }
}

const SERVER_ENTRY = 'virtual:site-kit/server'

/** The module the prerender step renders with: `render(key)` gives a page's markup. */
function serverEntry(site) {
  return {
    name: 'site-kit-server-entry',
    resolveId: (id) => (id === SERVER_ENTRY ? `\0${id}` : null),
    load: (id) =>
      id === `\0${SERVER_ENTRY}`
        ? `import { StrictMode, createElement as h } from 'react'
import { renderToString } from 'react-dom/server'
import { PAGE_COMPONENTS } from ${JSON.stringify(join(site.root, 'src/Pages.jsx'))}
export function render(key) {
  if (!PAGE_COMPONENTS[key]) throw new Error('src/Pages.jsx has no component for "' + key + '"')
  return renderToString(h(StrictMode, null, h(PAGE_COMPONENTS[key])))
}`
        : null,
  }
}

const nameOf = (key) => key.replace(/\//g, '-')

/** For the browser. */
export const clientConfig = (site) =>
  mergeConfig(
    {
      configFile: false,
      root: site.root,
      base: site.base,
      plugins: [react(), pageScripts(site)],
      build: {
        outDir: site.out,
        emptyOutDir: true,
        assetsInlineLimit: 8192,
        rollupOptions: {
          input: Object.fromEntries(site.pages.map((p) => [nameOf(p.key), join(site.root, p.file)])),
          output: {
            codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] },
          },
        },
      },
    },
    site.vite ?? {},
  )

/** For Node, to prerender with. The kit ships JSX, so it's bundled rather than left to Node. */
export const serverConfig = (site, outDir) =>
  mergeConfig(
    {
      configFile: false,
      root: site.root,
      base: site.base,
      logLevel: 'warn',
      publicDir: false,
      plugins: [react(), serverEntry(site)],
      ssr: { noExternal: ['site-kit'] },
      build: { ssr: true, outDir, emptyOutDir: true, rollupOptions: { input: { server: SERVER_ENTRY } } },
    },
    site.vite ?? {},
  )
