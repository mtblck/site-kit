import { useInViewLoop } from './useInViewLoop.js'

/**
 * A muted loop with a pause button, playing only while it's on screen (see
 * useInViewLoop). `media` is its video, poster, size (w and h), description
 * (alt) and, if it doesn't open on its first frame, `start` in seconds. `id`
 * ties the description to the video; the class names are the site's.
 */
export function LoopVideo({ media, id, className, buttonClass, srClass }) {
  const { ref, playing, toggle } = useInViewLoop(media.start)
  return (
    <figure className={className}>
      <video
        ref={ref}
        src={media.video}
        poster={media.poster}
        width={media.w}
        height={media.h}
        muted
        loop
        playsInline
        // The poster stands in until it's on screen, so a loop below the fold costs nothing.
        preload="none"
        aria-describedby={id}
      />
      <figcaption id={id} className={srClass}>
        {media.alt}
      </figcaption>
      <button type="button" className={buttonClass} onClick={toggle} aria-label={playing ? 'Pause the loop' : 'Play the loop'}>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
          {playing ? <path d="M2 1h3.5v12H2zM8.5 1H12v12H8.5z" /> : <path d="M3 1.5v11l9-5.5z" />}
        </svg>
      </button>
    </figure>
  )
}
