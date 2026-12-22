// The renderer's report as the page lists it beside the drawing, grouped by
// (array, row). The renderer's report has no step; an array or (array, row)
// pair the page does not know is listed as left out and counted, and the count
// becomes "at least".

export interface RendererEntry {
  row: string
  id?: string
  at?: string
  message: string
}

export type RendererGroup = 'leftOut' | 'limits' | 'drawnSimply' | 'layout'

export interface RendererList {
  groups: Record<RendererGroup, RendererEntry[]>
  /** Entries the renderer itself should not have produced; each carries a report link. */
  faults: RendererEntry[]
  /** Entries left out, counted. */
  count: number
  atLeast: boolean
}

/** Where each of the renderer's report arrays goes. `notDrawn` is split by row. */
export const RENDERER_ARRAYS = {
  repaired: 'unlisted',
  dropped: 'leftOut',
  notDrawn: 'byRow',
  images: 'leftOut',
  limits: 'limits',
  layout: 'layout',
  rendererFaults: 'faults',
} as const

export const NOT_DRAWN_ROWS: Readonly<Record<string, RendererGroup>> = {
  'not-drawn': 'leftOut',
  fallback: 'drawnSimply',
}

/** Groups whose entries are counted. */
export const COUNTED: ReadonlySet<RendererGroup> = new Set(['leftOut', 'limits'])

const isEntry = (v: unknown): v is RendererEntry =>
  v !== null && typeof v === 'object' && typeof (v as RendererEntry).message === 'string' &&
  typeof (v as RendererEntry).row === 'string'

export function rendererList (report: Record<string, unknown>): RendererList {
  const groups: RendererList['groups'] = { leftOut: [], limits: [], drawnSimply: [], layout: [] }
  const faults: RendererEntry[] = []
  let atLeast = false
  for (const [array, value] of Object.entries(report)) {
    if (!Array.isArray(value)) continue
    const rule = Object.hasOwn(RENDERER_ARRAYS, array) ? RENDERER_ARRAYS[array as keyof typeof RENDERER_ARRAYS] : undefined
    if (rule === 'unlisted') continue
    for (const v of value) {
      const e: RendererEntry = isEntry(v) ? v : { row: 'unknown', message: String(v) }
      if (rule === undefined) { atLeast = true; groups.leftOut.push(e); continue }
      if (rule === 'faults') { faults.push(e); continue }
      if (rule === 'byRow') {
        const g = Object.hasOwn(NOT_DRAWN_ROWS, e.row) ? NOT_DRAWN_ROWS[e.row] : undefined
        if (g === undefined) { atLeast = true; groups.leftOut.push(e) } else groups[g].push(e)
        continue
      }
      groups[rule].push(e)
    }
  }
  const count = groups.leftOut.length + groups.limits.length
  return { groups, faults, count, atLeast }
}
