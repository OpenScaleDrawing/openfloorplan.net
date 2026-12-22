// The renderer, at the pinned version. A render is a job of its own: what it
// gives is a drawing (capped for showing), a rejection, or a failure, and the
// renderer's list beside the drawing.

import { render, type RenderOptions, type RenderResult } from 'ofp:renderer'
import { MAX_SVG_CHARS } from '../limits.ts'
import { rendererList, type RendererList } from '../report/adapters/renderer.ts'

/** The function that renders; tests pass a wrapped one to inject faults. */
export type RenderFn = (input: string | Uint8Array | object, options?: RenderOptions) => RenderResult

export type Rendered =
  | { kind: 'drawn', svg: string, list: RendererList }
  | { kind: 'too-large', length: number, list: RendererList }
  | { kind: 'rejected', list: RendererList }
  | { kind: 'missing-svg', list: RendererList }
  | { kind: 'throw' }

/** Fixed, so that a drawing's ids do not depend on the file. */
export const ID_PREFIX = 'ofp'

export const realRender: RenderFn = render

export function renderFor (input: string | object, options: { view?: string | null, hairline: 'non-scaling' | 'fixed' }, fn: RenderFn = realRender, cap = MAX_SVG_CHARS): Rendered {
  let r: RenderResult
  try {
    const opts: RenderOptions = { idPrefix: ID_PREFIX, hairline: options.hairline }
    if (options.view !== undefined) opts.view = options.view
    r = fn(input, opts)
  } catch {
    return { kind: 'throw' }
  }
  const list = rendererList(r.report as Record<string, unknown>)
  if (r.report.rejected) return { kind: 'rejected', list }
  if (typeof r.svg !== 'string') return { kind: 'missing-svg', list }
  if (r.svg.length > cap) return { kind: 'too-large', length: r.svg.length, list }
  return { kind: 'drawn', svg: r.svg, list }
}

/** Download SVG: the file's default view, with lines of a fixed width. Posted as a Blob. */
export function svgBlob (input: string | object, fn: RenderFn = realRender): Blob | undefined {
  const r = fn(input, { idPrefix: ID_PREFIX, hairline: 'fixed' })
  return typeof r.svg === 'string' ? new Blob([r.svg], { type: 'image/svg+xml' }) : undefined
}
