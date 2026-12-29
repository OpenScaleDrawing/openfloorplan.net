// DOM glue shared by the two tool pages. Text from a file only ever goes in
// as text (textContent); the one parse is the drawing, as SVG.

import { common } from '../copy/common.ts'
import { FileWorker, type WorkerLike } from '../job.ts'
import type { Capped } from '../report/caps.ts'
import { reportLink, type Component, type ErrorKind, type Repo } from '../report-link.ts'
import type { FormatKey } from '../report/shape.ts'

export const $ = <T extends Element = HTMLElement>(root: ParentNode, ref: string): T => {
  const el = root.querySelector<T>(`[data-ref="${ref}"]`)
  if (!el) throw new Error(`the page has no ${ref}`)
  return el
}

export const show = (el: Element, on: boolean): void => { (el as HTMLElement).hidden = !on }

export const setText = (el: Element, text: string): void => { el.textContent = text }

/** A live region's text, written only when it changes, so nothing is announced twice. */
export const setLive = (el: Element, text: string): void => { if (el.textContent !== text) el.textContent = text }

export function clear (el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild)
}

export function make<K extends keyof HTMLElementTagNameMap> (tag: K, text?: string, attrs: Record<string, string> = {}): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (text !== undefined) el.textContent = text
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  return el
}

/** A capped list: its first entries, then "and N more". */
export function fillList<T> (ul: Element, list: Capped<T>, line: (item: T) => string): void {
  clear(ul)
  for (const item of list.first) ul.appendChild(make('li', line(item)))
  const more = list.count - list.first.length
  if (more > 0) ul.appendChild(make('li', common.andMore(more), { 'data-more': '' }))
}

/** The pinned commits, as the page was built with them. */
export function readPins (root: HTMLElement): Record<string, { commit: string, short: string }> {
  try {
    return JSON.parse(root.dataset.pins ?? '{}') as Record<string, { commit: string, short: string }>
  } catch {
    return {}
  }
}

export const shortPins = (pins: Record<string, { short: string }>): Partial<Record<Component, string>> =>
  Object.fromEntries(Object.entries(pins).map(([k, v]) => [k, v.short])) as Partial<Record<Component, string>>

/** Sets a report link, or hides it. */
export function setLink (a: HTMLAnchorElement, link: { repo: Repo, errorKind: ErrorKind } | null, page: 'converter' | 'viewer', pins: Partial<Record<Component, string>>, extra: { from?: FormatKey, to?: FormatKey, step?: { n: number, of: number } } = {}): void {
  if (!link) { show(a, false); a.removeAttribute('href'); return }
  a.href = reportLink({ repo: link.repo, page, errorKind: link.errorKind, pins, ...extra })
  show(a, true)
}

/**
 * Parses the renderer's SVG as SVG and puts it in the box. Returns false on a
 * parser error, so the page can say the renderer failed.
 */
export function insertSvg (box: Element, svg: string, label: string): SVGSVGElement | undefined {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  const root = doc.documentElement
  if (doc.getElementsByTagName('parsererror').length || root.nodeName.toLowerCase() !== 'svg') return undefined
  const node = document.importNode(root, true) as unknown as SVGSVGElement
  node.setAttribute('role', 'img')
  node.setAttribute('aria-label', label)
  clear(box)
  box.appendChild(node)
  // The drawing box is a tab stop only while it holds a drawing to scroll.
  ;(box as HTMLElement).tabIndex = 0
  return node
}

/** Empties the drawing box, and takes it out of the tab order. */
export function clearDrawing (box: Element): void {
  clear(box)
  box.removeAttribute('tabindex')
}

/** The file's worker, at the address the page was built with. */
export function fileWorker (root: HTMLElement, file: File): FileWorker {
  const url = root.dataset.worker ?? '/app/worker.js'
  return new FileWorker(() => new Worker(url, { type: 'module' }) as unknown as WorkerLike, () => file.arrayBuffer())
}

/**
 * Takes the first file from a picker or a drop, and clears the picker. The
 * picker works before this script has loaded, so a file already in it is taken
 * too, once the page's setup has finished.
 */
export function wireFileInput (root: HTMLElement, onFile: (f: File) => void): void {
  const input = $<HTMLInputElement>(root, 'file')
  const take = (): void => {
    const f = input.files?.[0]
    input.value = ''
    if (f) onFile(f)
  }
  input.addEventListener('change', take)
  if (input.files?.length) queueMicrotask(take)
  document.addEventListener('dragover', (e) => e.preventDefault())
  document.addEventListener('drop', (e) => {
    e.preventDefault()
    const f = e.dataTransfer?.files?.[0]
    if (f) onFile(f)
  })
}

/** Saves a Blob under a name, through a link the page does not keep. */
export function saveBlob (blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = make('a', '', { href: url, download: name })
  a.hidden = true
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
