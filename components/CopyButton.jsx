import { useCopy } from './useCopy.js'

/**
 * Copies text and says so in words, announced politely to screen readers. The
 * button keeps its name; only the status line changes. The class names are the
 * site's.
 */
export function CopyButton({ text, label = 'Copy code', className, statusClass }) {
  const { status, copy } = useCopy(text, { clearAfter: 2500, failed: 'Copy failed: select the text and copy it instead' })
  return (
    <span className={className}>
      <button type="button" onClick={copy} aria-label={label}>
        Copy
      </button>
      <span role="status" className={statusClass}>
        {status}
      </span>
    </span>
  )
}
