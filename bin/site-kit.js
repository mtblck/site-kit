#!/usr/bin/env node
/** Runs from a site's folder: `site-kit dev | build | fonts | verify`. */
import { loadSite } from '../build/site.js'

const COMMANDS = {
  async dev(site) {
    const { createServer } = await import('vite')
    const { clientConfig } = await import('../build/vite.js')
    const { buildStars } = await import('../build/stars.js')
    await buildStars(site)
    const server = await createServer(clientConfig(site))
    await server.listen()
    server.printUrls()
  },
  build: async (site) => (await import('../build/build.js')).buildSite(site),
  fonts: async (site) => (await import('../build/fonts.js')).buildFonts(site),
  verify: async (site) => (await import('../verify/index.js')).verify(site),
}

const command = process.argv[2]
if (!Object.hasOwn(COMMANDS, command ?? '')) {
  console.error(`Usage: site-kit ${Object.keys(COMMANDS).join(' | ')}`)
  process.exit(2)
}
try {
  await COMMANDS[command](await loadSite())
} catch (error) {
  console.error(`\nsite-kit ${command}:\n  ${process.env.DEBUG ? error.stack : error.message}\n`)
  process.exit(1)
}
