/**
 * Asks GitHub, once per build, how many stars the site's repo has, for the
 * "Star on GitHub" link in its tip menu. Asking here keeps the pages' CSP at
 * connect-src 'self', and visitors never call GitHub.
 *
 * If GitHub can't answer, or the count is below the config's `min`, it is null
 * and the link shows none: a build never fails over it. Written to
 * src/stars.json, which isn't committed.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { githubStars } from 'tipjar'

export async function buildStars(site) {
  if (!site.stars) return
  const token = process.env.GITHUB_TOKEN
  const stars = await githubStars(site.repo, { cacheFor: 0, min: site.stars.min, ...(token ? { token } : {}) })
  writeFileSync(join(site.root, 'src/stars.json'), `${JSON.stringify({ repo: site.repo, stars: stars ?? null })}\n`)
  console.log(stars === undefined ? '  Stars: no count to show.' : `  Stars: ${stars}.`)
}
