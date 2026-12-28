import { useEffect, useRef } from 'react'
import { mount } from 'tipjar'
import { GITHUB_MARK } from './github-mark.js'
import { setTipjarColors } from './tipjar-colors.js'

/**
 * Matt's tip button from his tipjar package, on a skill site: a menu with a
 * Ko-fi link and a "Star on GitHub" link. The star count is fetched when the
 * site builds (build/stars.js), so visitors never call GitHub.
 * The button hides once `footer`, which has the same links, is in view.
 *
 * `stars` is the site's src/stars.json. A site whose CSS doesn't color the button
 * passes its `theme`, and the button takes tipjar's own colors for it.
 */
export function useSupportButton({ kofi, stars: { repo, stars }, className, footer, theme }) {
  const jar = useRef(null)
  useEffect(() => {
    const mounted = mount({
      label: 'Support',
      icon: 'coffee',
      className,
      links: [
        { href: kofi, label: 'Buy me a coffee', icon: 'coffee', description: 'Matt Black on Ko-fi' },
        {
          href: `https://github.com/${repo}`,
          label: 'Star on GitHub',
          icon: { svg: GITHUB_MARK },
          description: repo,
          ...(stars ? { count: stars } : {}),
        },
      ],
      target: document.getElementById('main'),
      hideWhenVisible: footer,
    })
    jar.current = mounted
    return () => mounted.destroy()
  }, [kofi, repo, stars, className, footer])
  useEffect(() => {
    // The menu's list sits outside the button, so its colors go on the wrapper both share.
    if (theme) setTipjarColors(jar.current.element.parentElement, theme)
  }, [theme])
}
