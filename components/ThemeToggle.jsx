import { useState } from 'react'
import './theme-toggle.css'

// A sun or moon showing the theme you'd switch to, in a quiet square button.
const iconProps = { width: 18, height: 18, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, 'aria-hidden': true }
const MoonIcon = () => (
  <svg {...iconProps}>
    <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" strokeLinejoin="round" />
  </svg>
)
const SunIcon = () => (
  <svg {...iconProps}>
    <circle cx="8" cy="8" r="2.75" />
    <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" strokeLinecap="round" />
  </svg>
)

/**
 * The icon turns as it swaps, so the change of theme reads as one motion. Plain
 * CSS (theme-toggle.css), so it adds no animation library.
 */
export function ThemeToggle({ theme, onToggle, className = '' }) {
  // Only a swap turns the icon, not the first paint or hydration.
  const [turned, setTurned] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        setTurned(true)
        onToggle()
      }}
      data-turned={turned || undefined}
      aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
      title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
      className={`theme-toggle ${className}`}
    >
      {/* Keyed on the theme, so each swap mounts a new icon and replays its turn. */}
      <span key={theme} className="theme-toggle-icon">
        {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
      </span>
    </button>
  )
}
