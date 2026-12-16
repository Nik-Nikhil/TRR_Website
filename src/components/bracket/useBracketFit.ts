import { useLayoutEffect, useRef, useState } from "react"

export default function useBracketFit() {
  const viewportRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [scrollMode, setScrollMode] = useState(false)

  useLayoutEffect(() => {
    const viewport = viewportRef.current
    const frame = frameRef.current
    if (!viewport || !frame) return

    const fit = () => {
      const width = frame.offsetWidth
      const height = frame.offsetHeight
      if (!width || !height) return
      const availableHeight = Math.max(1, viewport.clientHeight - 88)
      const fitScale = Math.min(
        1,
        (viewport.clientWidth - 32) / width,
        availableHeight / height,
      )
      const shouldScroll = fitScale < 0.56
      const next = shouldScroll ? 1 : fitScale
      setScale((current) => Math.abs(current - next) < 0.001 ? current : next)
      setScrollMode((current) => current === shouldScroll ? current : shouldScroll)
    }

    const observer = new ResizeObserver(fit)
    observer.observe(viewport)
    observer.observe(frame)
    fit()
    return () => observer.disconnect()
  }, [])

  return { viewportRef, frameRef, scale, scrollMode }
}
