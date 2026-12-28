import { Fragment } from 'react'
import sites from '../sites.json' with { type: 'json' }

/** The footer's links to Matt's other skill sites, from sites.json: "Also by Matt: Logowright · Crawlspace". */
export function AlsoBy({ slug }) {
  return (
    <>
      Also by Matt:{' '}
      {sites
        .filter((site) => site.slug !== slug)
        .map((site, i) => (
          <Fragment key={site.slug}>
            {/* The dot stays at the end of a line, never at the start of the next. */}
            {i > 0 && '\u00a0· '}
            <a href={site.href}>{site.title}</a>
          </Fragment>
        ))}
    </>
  )
}
