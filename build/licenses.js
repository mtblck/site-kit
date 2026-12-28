/**
 * Writes third-party-licenses.txt beside the site: the license of every package
 * whose code or files ship to visitors, since MIT and the OFL both ask for it.
 * The packages are the ones the browser bundle took modules from (Vite's build
 * says which), and the site's fonts. A stylesheet's own @import isn't in that
 * list, so import a package's CSS from JavaScript.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** The folder of the package a module is in, or null for the site's own code. */
export function packageDir(id) {
  const at = id.lastIndexOf('node_modules/')
  if (at === -1) return null
  const from = at + 'node_modules/'.length
  const parts = id.slice(from).split('/')
  return id.slice(0, from) + parts.slice(0, parts[0].startsWith('@') ? 2 : 1).join('/')
}

const LICENSE = /^(licen[cs]e|copying)(\.(md|txt))?$/i

function section(dir) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const file = readdirSync(dir).find((name) => LICENSE.test(name))
  const text = file && readFileSync(join(dir, file), 'utf8').trim()
  return `${pkg.name} ${pkg.version} (${pkg.license ?? 'unknown license'})\n${pkg.homepage ?? ''}\n\n${text || `License: ${pkg.license ?? 'unknown'}`}`
}

/** GitHub's mark is copied into components/github-mark.js, so no package stands for it. */
const OCTICONS = `Octicons: the GitHub mark (MIT)
https://primer.style/octicons

Copyright (c) 2026 GitHub Inc.

${readFileSync(new URL('../LICENSE', import.meta.url), 'utf8').split(/Copyright.*\n/)[1].trim()}`

/** `modules` are the ids of the modules in the browser bundle. */
export function buildLicenses(site, modules) {
  const dirs = new Set([
    ...modules.map((id) => packageDir(id.replace(/^\0/, '').split('?')[0])).filter(Boolean),
    ...(site.fonts ?? []).map(({ pkg }) => join(site.root, 'node_modules', pkg)),
  ])
  const missing = [...dirs].filter((dir) => !existsSync(join(dir, 'package.json')))
  if (missing.length) throw new Error(`no package.json in ${missing.join(', ')}`)
  const sections = [...dirs].map(section)
  if (modules.some((id) => id.endsWith('/github-mark.js'))) sections.push(OCTICONS)
  sections.sort()
  const intro = `Third-party software in ${site.title}'s site\n\nThe site serves code and fonts from these packages. Each one's license follows.`
  writeFileSync(join(site.out, 'third-party-licenses.txt'), `${[intro, ...sections].join(`\n\n${'='.repeat(72)}\n\n`)}\n`)
  console.log(`  Licenses: ${sections.length} packages.`)
}
