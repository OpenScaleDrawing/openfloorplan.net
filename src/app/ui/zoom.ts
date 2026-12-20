// Zoom in the drawing box. Fit makes the drawing as wide as the box; In and
// Out multiply or divide the scale by 1.5, within ×0.25 to ×32 of fit, and
// keep the drawing point at the box's centre where it was. Panning is the
// box's own scrolling.

export const ZOOM_STEP = 1.5
export const MIN_SCALE = 0.25
export const MAX_SCALE = 32

export type ZoomAction = 'fit' | 'in' | 'out'

export function nextScale (scale: number, action: ZoomAction): number {
  if (action === 'fit') return 1
  const next = action === 'in' ? scale * ZOOM_STEP : scale / ZOOM_STEP
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, next))
}

export interface BoxView {
  scrollLeft: number
  scrollTop: number
  clientWidth: number
  clientHeight: number
}

/** The scroll position that keeps the box's centre on the same drawing point after a scale change. */
export function scrollFor (box: BoxView, from: number, to: number): { scrollLeft: number, scrollTop: number } {
  const k = to / from
  const cx = box.scrollLeft + box.clientWidth / 2
  const cy = box.scrollTop + box.clientHeight / 2
  return {
    scrollLeft: Math.max(0, cx * k - box.clientWidth / 2),
    scrollTop: Math.max(0, cy * k - box.clientHeight / 2),
  }
}

/** The SVG's width, in pixels, at a scale of fit. */
export const svgWidth = (boxWidth: number, scale: number): number => boxWidth * scale
