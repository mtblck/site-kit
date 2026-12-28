import { useEffect, useRef, useState } from 'react'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Plays a muted, looping <video> while it's on screen and pauses it off screen.
 * With reduced motion it waits on its poster until asked. Put `ref` on the
 * video and `toggle` on its button, which it needs because it loops for good.
 * `start` is the second to open on, when the first frame says little.
 */
export function useInViewLoop(start = 0) {
  const ref = useRef(null)
  const wanted = useRef(true)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const video = ref.current
    if (reducedMotion()) wanted.current = false
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && wanted.current) video.play().catch(() => {})
        else video.pause()
      },
      { threshold: 0.25 },
    )
    io.observe(video)
    const toStart = () => {
      if (start) video.currentTime = start
    }
    const on = () => setPlaying(true)
    const off = () => setPlaying(false)
    video.addEventListener('loadedmetadata', toStart, { once: true })
    video.addEventListener('play', on)
    video.addEventListener('pause', off)
    return () => {
      io.disconnect()
      video.removeEventListener('loadedmetadata', toStart)
      video.removeEventListener('play', on)
      video.removeEventListener('pause', off)
    }
  }, [start])
  const toggle = () => {
    const video = ref.current
    wanted.current = video.paused
    if (video.paused) video.play().catch(() => {})
    else video.pause()
  }
  return { ref, playing, toggle }
}
