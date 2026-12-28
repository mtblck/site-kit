/** Serves a site's dist/ with the headers its vercel.json sends, so the CSP holds here as it does live. */
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { headersFor } from '../build/headers.js'

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
  '.vtt': 'text/vtt',
  '.mp4': 'video/mp4',
}

/** An address no site has, for its not-found page. */
export const MISSING = 'no-such-page/'

export function serve(site) {
  const blocks = JSON.parse(readFileSync(join(site.root, 'vercel.json'), 'utf8')).headers ?? []
  return createServer((req, res) => {
    const path = normalize(decodeURIComponent(req.url.split('?')[0]))
    const folder = join(site.dist, path, 'index.html')
    const file = existsSync(folder) ? folder : join(site.dist, path)
    for (const [key, value] of Object.entries(headersFor(blocks, path))) res.setHeader(key, value)
    if (!extname(file) || !existsSync(file)) {
      res.statusCode = 404
      res.setHeader('Content-Type', 'text/html')
      return res.end(readFileSync(join(site.dist, '404.html')))
    }
    res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
    const body = readFileSync(file)
    // Ranges, as Vercel serves them: without them a browser can't seek a video.
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
    if (!range || Number(range[1]) >= body.length) return res.end(body)
    const from = Number(range[1])
    const to = Math.min(range[2] ? Number(range[2]) : Infinity, body.length - 1)
    res.statusCode = 206
    res.setHeader('Content-Range', `bytes ${from}-${to}/${body.length}`)
    return res.end(body.subarray(from, to + 1))
  })
}
