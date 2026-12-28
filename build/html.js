/** How build/build.js puts a page together: its markup and its JSON-LD. Strings in, strings out. */
import { cspFor } from './headers.js'
import { AUTHOR, ORIGIN } from './site.js'

/** The key of a site's not-found page in PAGE_COMPONENTS. */
export const NOT_FOUND = '404'

const EMPTY_ROOT = '<div id="root"></div>'

const jsonLdTag = (data) =>
  // JSON-LD is data, not script, so the CSP's script-src does not apply to it.
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')}</script>`

// A page whose CSP has no 'unsafe-inline' in style-src can't carry
// style attributes: the browser drops them, and hydration doesn't put them back.
// So any on such a page fails the build.
export function strictStyles(headerBlocks, url) {
  const styles = cspFor(headerBlocks, url, 'style-src')
  return styles !== undefined && !styles.includes("'unsafe-inline'")
}

/**
 * The overview's built HTML as the site's not-found page, before anything is
 * rendered in it: the same scripts and styles, a head of its own, and no address.
 */
export function notFoundPage(html) {
  const page = html
    // The overview's title opens with the site's name: "Demo: a demo" gives "Not found · Demo".
    .replace(/<title>([^<:]*)[^<]*<\/title>/, (_, name) => `<title>Not found · ${name.trim()}</title>\n    <meta name="robots" content="noindex" />`)
    .replace(/\s*<(?:link|meta)\b[^>]*\b(?:rel="canonical"|name="(?:description|twitter:[^"]*)"|property="og:[^"]*")[^>]*>/g, '')
    .replace(/(<body\b[^>]*\bdata-page=")[^"]*"/, `$1${NOT_FOUND}"`)
  if (!page.includes('content="noindex"') || !page.includes(`data-page="${NOT_FOUND}"`)) throw new Error('index.html needs a <title> and a <body data-page>')
  const left = page.match(/"(?:canonical|description|og:[^"]*|twitter:[^"]*)"/)
  if (left) throw new Error(`the not-found page still has the overview's ${left[0]}`)
  return page
}

/** A built page with its markup in the empty root. `strict` pages may carry no style attribute (strictStyles). */
export function fillRoot(html, markup, { strict = false } = {}) {
  if (!html.includes(EMPTY_ROOT)) throw new Error('no empty root')
  if (!markup.startsWith('<')) throw new Error('nothing rendered')
  const inline = strict && markup.match(/<[^>]*\sstyle="[^"]*"/)
  if (inline) throw new Error(`a style attribute its CSP will block: ${inline[0]}`)
  // A function, so a "$&" in the markup stays as it is.
  return html.replace(EMPTY_ROOT, () => `<div id="root">${markup}</div>`)
}

/** What a page's own head says about it, as written there. */
export const metaOf = (html) => {
  const head = html.slice(0, html.indexOf('</head>'))
  const attr = (re) => head.match(re)?.[1]
  return {
    title: attr(/<title>([^<]*)<\/title>/),
    description: attr(/<meta name="description" content="([^"]*)"/),
    url: attr(/<link rel="canonical" href="([^"]*)"/),
    image: attr(/<meta property="og:image" content="([^"]*)"/),
  }
}
// Text from the heads is already escaped for HTML; JSON wants it plain.
const unescape = (text) =>
  text?.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

/**
 * A page's JSON-LD, from the site's config and the page's own hand-written head.
 * The overview is a SoftwareApplication, and every other page a WebPage that is
 * part of it, with a breadcrumb.
 */
export function pageJsonLd(site, page, html) {
  const meta = metaOf(html)
  const home = `${ORIGIN}${site.base}`
  const app = `${home}#app`
  if (page.key === 'home') {
    return {
      '@type': 'SoftwareApplication',
      '@id': app,
      name: site.title,
      description: site.description,
      url: home,
      applicationCategory: 'DeveloperApplication',
      applicationSubCategory: 'Claude Code plugin',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      ...(meta.image ? { image: meta.image } : {}),
      sameAs: [`https://github.com/${site.repo}`],
      author: AUTHOR,
    }
  }
  // "Skills · Front Door" names itself "Skills"; a title without a separator stays whole.
  const name = unescape(meta.title).split(' · ')[0]
  return {
    '@type': 'WebPage',
    name: unescape(meta.title),
    description: unescape(meta.description),
    url: meta.url,
    isPartOf: { '@type': 'SoftwareApplication', '@id': app, name: site.title, url: home },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: site.title, item: home },
        { '@type': 'ListItem', position: 2, name, item: meta.url },
      ],
    },
  }
}

/** The page with `data` as JSON-LD at the end of its head. */
export const withJsonLd = (html, data) => html.replace('</head>', () => `  ${jsonLdTag(data)}\n  </head>`)
