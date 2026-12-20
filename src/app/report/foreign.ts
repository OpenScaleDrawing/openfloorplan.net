// Other apps' data in an OFP file, which a conversion from OFP to another app
// cannot carry. The page counts it from the file itself, so that every target
// counts it the same way; the converters' own lines about it are dropped by
// key (adapters). Each element is counted once, and not at all if the step
// already lists it as lost.

import { fileFormats } from '../../data/file-formats.mjs'
import { common } from '../copy/common.ts'
import type { Entry, FormatKey } from './shape.ts'

/** OFP's element lists, as its checks list them. */
export const ELEMENT_LISTS = ['walls', 'separators', 'openings', 'rooms', 'areas', 'stairs', 'floorOpenings',
  'items', 'worktops', 'shapes', 'labels', 'dimensions', 'images', 'compasses', 'scaleBars'] as const

/** Marks the entries computed here, so that counting can tell them from a converter's. */
export const FOREIGN_KEY = 'foreign-data'

/** The id SimpleDraw gives the view that is its canvas. */
const SD_CANVAS_VIEW_ID = 'simpledraw.canvas'

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

/** The name the page gives an extension namespace: an app's own name, else the namespace as written. */
export const appName = (ns: string): string => fileFormats.find(f => f.ns === ns)?.name ?? ns

const isPoint = (p: unknown): boolean => Array.isArray(p) && p.length === 2 && p.every(v => typeof v === 'number' && Number.isFinite(v))
const givesCanvas = (view: Record<string, unknown>): boolean => {
  const b = view.bounds
  if (!Array.isArray(b) || b.length < 3 || !b.every(isPoint)) return false
  const xs = b.map(p => (p as number[])[0])
  const ys = b.map(p => (p as number[])[1])
  return Math.max(...xs) - Math.min(...xs) > 0 && Math.max(...ys) - Math.min(...ys) > 0
}

/**
 * The view SimpleDraw's import treats as its canvas: the default view when its
 * bounds give a canvas, else the `simpledraw.canvas` view when its bounds do,
 * else the `simpledraw.canvas` view whatever its bounds.
 */
export function simpledrawCanvasView (doc: Record<string, unknown>): Record<string, unknown> | undefined {
  const views = Array.isArray(doc.views) ? doc.views : []
  const byId = (id: unknown): Record<string, unknown> | undefined =>
    typeof id === 'string' ? views.find((v): v is Record<string, unknown> => isObject(v) && v.id === id) : undefined
  for (const v of [byId(doc.defaultView), byId(SD_CANVAS_VIEW_ID)]) if (v && givesCanvas(v)) return v
  return byId(SD_CANVAS_VIEW_ID)
}

export interface ForeignOptions {
  /** The step's target. Its own namespace is not foreign to it. */
  to: FormatKey
  /** Namespaces already counted in an earlier step. */
  exclude?: readonly string[]
  /** Count only these namespaces. */
  only?: readonly string[]
  /** Elements the step already lists as lost. */
  lost?: ReadonlySet<string>
}

export function foreignEntries (doc: unknown, opts: ForeignOptions): Entry[] {
  if (!isObject(doc)) return []
  const own = fileFormats.find(f => f.key === opts.to)?.ns
  const skip = new Set([...(own ? [own] : []), ...(opts.exclude ?? [])])
  const lost = opts.lost ?? new Set<string>()
  const out: Entry[] = []
  const entry = (ns: string, where: { elementId: string } | { fileLevel: true }): void => {
    const text = common.dataOnly(appName(ns))
    out.push({ kind: 'lost', app: ns, ...where, text, group: text, key: FOREIGN_KEY })
  }
  const namespaces = (ext: unknown): string[] =>
    isObject(ext) ? Object.keys(ext).filter(ns => !skip.has(ns) && (!opts.only || opts.only.includes(ns))) : []

  // The file's own extensions. SimpleDraw's elements kept whole are counted one
  // by one, as the export lists them: points and ellipses are not listed there,
  // so they are not counted here either.
  if (isObject(doc.extensions)) {
    for (const ns of namespaces(doc.extensions)) {
      const data = doc.extensions[ns]
      if (ns === 'simpledraw' && isObject(data) && Array.isArray(data.elements)) {
        for (const el of data.elements) {
          if (!isObject(el) || typeof el.id !== 'string') continue
          if (el.type === 'point' || el.type === 'ellipse') continue
          if (lost.has(el.id)) continue
          entry(ns, { elementId: el.id })
        }
        if (Object.keys(data).some(k => k !== 'elements')) entry(ns, { fileLevel: true })
      } else {
        entry(ns, { fileLevel: true })
      }
    }
  }

  // SimpleDraw's import reports another app's data on its canvas view itself.
  const canvas = opts.to === 'simpledraw' ? simpledrawCanvasView(doc) : undefined
  const lists: string[] = ['levels', 'views', ...ELEMENT_LISTS]
  for (const list of lists) {
    const els = doc[list]
    if (!Array.isArray(els)) continue
    for (const el of els) {
      if (!isObject(el) || typeof el.id !== 'string' || el === canvas) continue
      if (lost.has(el.id)) continue
      for (const ns of namespaces(el.extensions)) entry(ns, { elementId: el.id })
    }
  }
  return out
}
