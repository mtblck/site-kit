/**
 * tipjar's default colors on each kind of page, as its style.css sets them.
 * tipjar follows the device's light or dark setting; a page with its own theme
 * switch can be set apart from it, so it hands the button its theme's colors.
 */
export const PAGE_DEFAULTS = {
  light: { bg: '#1f1d2b', text: '#ffffff', ring: '#ffffff' },
  dark: { bg: '#f4f1ea', text: '#1f1d2b', ring: '#15141c' },
}

/** Gives a mounted tip button a theme's colors, or `bg` and `text` of its own. Through the CSSOM, which a strict CSP allows. */
export function setTipjarColors(element, theme, { bg, text } = {}) {
  const defaults = PAGE_DEFAULTS[theme] ?? PAGE_DEFAULTS.light
  element.style.setProperty('--tipjar-bg', bg || defaults.bg)
  element.style.setProperty('--tipjar-label', text || defaults.text)
  element.style.setProperty('--tipjar-ring', defaults.ring)
}
