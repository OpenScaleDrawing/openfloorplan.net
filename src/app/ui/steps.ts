// A step's loss report as the page lays it out: grouped by kind (lost,
// changed, kept for one app, notes), each kind under its own heading, and
// within a kind by the converter's own headings.

import type { EntryGroup } from '../report/count.ts'
import type { Kind } from '../report/shape.ts'

export interface KindSection {
  kind: Kind
  /** The kind's groups in order; a group with no heading of its own has `group` undefined. */
  groups: EntryGroup[]
}

export function stepOutline (groups: readonly EntryGroup[]): KindSection[] {
  const out: KindSection[] = []
  for (const g of groups) {
    let k = out.find(x => x.kind === g.kind)
    if (!k) { k = { kind: g.kind, groups: [] }; out.push(k) }
    k.groups.push(g)
  }
  // Entries with no heading of their own come first in their kind, so none
  // sits under another group's heading.
  for (const k of out) k.groups.sort((a, b) => Number(a.group !== undefined) - Number(b.group !== undefined))
  return out
}

/** An entry's line: its element, unless the converter's text already names it, then the text. */
export const entryLine = (e: { elementId?: string, text: string }): string =>
  e.elementId && !e.text.includes(e.elementId) ? `${e.elementId}: ${e.text}` : e.text
