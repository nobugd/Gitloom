import { useState } from 'react'
import { AnimatePresence, m } from 'motion/react'

/**
 * Rolls numeric counters locally inside a clipped inline box without shifting
 * neighboring text or resizing the parent badge.
 */
export default function RollingNumber({
  value,
  className = ''
}: {
  value: number
  className?: string
}): JSX.Element {
  const [track, setTrack] = useState({ value, dir: 1 })
  if (track.value !== value) {
    setTrack({ value, dir: value >= track.value ? 1 : -1 })
  }

  return (
    <span className={`relative inline-flex overflow-hidden align-baseline tabular-nums ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span
          key={value}
          initial={{ y: track.dir > 0 ? '85%' : '-85%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: track.dir > 0 ? '-85%' : '85%', opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 0.8, 0.2, 1] }}
          className="inline-block"
        >
          {value}
        </m.span>
      </AnimatePresence>
    </span>
  )
}
