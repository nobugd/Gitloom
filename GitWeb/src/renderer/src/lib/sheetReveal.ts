export const SHEET_SPRING = 'cubic-bezier(0.32, 0.72, 0, 1)'
export const SHEET_EXPO = 'cubic-bezier(0.16, 1, 0.3, 1)'
export const SHEET_CLOSE_EASE = 'cubic-bezier(0.4, 0, 0.2, 1)'

/**
 * Two clip-path keyframes: a circle the size of `origin` (first frame) and
 * grown to cover `sheet` (second). Falls back to a horizontal slide when no
 * origin element is measurable.
 */
export function circleRevealFrames(sheet: HTMLElement, origin: HTMLElement | null): [Keyframe, Keyframe] {
  const s = sheet.getBoundingClientRect()
  const o = origin?.getBoundingClientRect()
  if (!o || (o.width === 0 && o.height === 0)) {
    return [{ transform: `translateX(${s.width}px)` }, { transform: 'translateX(0px)' }]
  }
  const cx = o.left + o.width / 2 - s.left
  const cy = o.top + o.height / 2 - s.top
  const r = Math.hypot(Math.max(cx, s.width - cx), Math.max(cy, s.height - cy))
  const startR = Math.max(o.width, o.height) / 2
  return [{ clipPath: `circle(${startR}px at ${cx}px ${cy}px)` }, { clipPath: `circle(${r}px at ${cx}px ${cy}px)` }]
}
