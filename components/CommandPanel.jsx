import { blurAfterPointer, useCopy } from './useCopy.js'

/**
 * A command or prompt with a Copy button. What happened shows on the button, so
 * a copy the browser refuses is seen as well as announced in the status line.
 * `label` names the button for screen readers; the class names are the site's.
 */
export function CommandPanel({ code, label = 'Copy', className, buttonClass, srClass }) {
  const { status, word, copy } = useCopy(code)
  return (
    <div className={className}>
      <pre tabIndex={0}>
        <code translate="no">{code}</code>
      </pre>
      <button
        type="button"
        className={buttonClass}
        onClick={(e) => {
          copy()
          blurAfterPointer(e)
        }}
        aria-label={label}
      >
        <span>{word}</span>
      </button>
      <span role="status" className={srClass}>
        {status}
      </span>
    </div>
  )
}
