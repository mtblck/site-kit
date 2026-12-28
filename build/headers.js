/** What a vercel.json's `headers` send on a path. */

/** The headers on `path`, by lowercase name. Where two blocks set one, the later wins, as on Vercel. */
export const headersFor = (blocks = [], path) =>
  Object.fromEntries(
    blocks
      .filter((block) => new RegExp(`^${block.source}$`).test(path))
      .flatMap((block) => block.headers)
      .map(({ key, value }) => [key.toLowerCase(), value]),
  )

/** What the CSP on `path` allows for a directive, falling back to default-src as browsers do. Undefined without either. */
export function cspFor(blocks, path, directive) {
  const csp = headersFor(blocks, path)['content-security-policy'] ?? ''
  const rules = new Map(
    csp
      .split(';')
      .map((rule) => rule.trim().split(/\s+(.*)/s))
      .map(([name, value]) => [name.toLowerCase(), value ?? '']),
  )
  return rules.get(directive) ?? rules.get('default-src')
}
