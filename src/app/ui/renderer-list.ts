// The renderer's list beside a drawing, with a report link on each fault.

import { common } from '../copy/common.ts'
import type { Capped } from '../report/caps.ts'
import { reportLink, type Component } from '../report-link.ts'
import { clear, fillList, make } from './dom.ts'

interface Item { id?: string, at?: string, message: string }
export interface PostedList { groups: Record<string, Capped<Item>>, faults: Capped<Item>, count: number, atLeast: boolean }

const TITLES: Record<string, string> = {
  leftOut: common.rendererLeftOut,
  limits: common.rendererLimits,
  drawnSimply: common.rendererDrawnSimply,
  layout: common.rendererLayout,
}

const line = (i: Item): string => [i.id ?? i.at, i.message].filter(Boolean).join(': ')

export function fillRendererList (box: Element, list: PostedList, page: 'converter' | 'viewer', pins: Partial<Record<Component, string>>): void {
  clear(box)
  if (list.count === 0 && list.faults.count === 0) return
  // One line, which opens to the detail; faults are a bug, so they stay in view.
  const details = make('details')
  details.appendChild(make('summary', common.rendererCount(list.count, list.atLeast), { 'data-ref': 'renderer-count' }))
  if (list.count > 0) box.appendChild(details)
  for (const [k, title] of Object.entries(TITLES)) {
    const g = list.groups[k]
    if (!g || g.count === 0) continue
    details.appendChild(make('h4', title))
    const ul = make('ul')
    fillList(ul, g, line)
    details.appendChild(ul)
  }
  if (list.faults.count > 0) {
    box.appendChild(make('h4', common.rendererFault))
    const ul = make('ul', undefined, { 'data-ref': 'renderer-faults' })
    fillList(ul, list.faults, line)
    box.appendChild(ul)
    const a = make('a', common.reportIt, { 'data-ref': 'renderer-fault-link', rel: 'noopener', target: '_blank' })
    a.href = reportLink({ repo: 'ofp-converters', page, errorKind: 'renderer-fault', pins: { renderer: pins.renderer } })
    box.appendChild(a)
  }
}
