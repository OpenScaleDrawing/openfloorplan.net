// A step's loss report as the page lays it out: grouped by kind (lost,
// changed, kept for one app, notes), each kind under its own heading, and
// within a kind by the converter's own headings.

import { converter as copy } from '../copy/converter.ts'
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

/**
 * A step's summary line: the count of what it left out or changed (the
 * step's own count, so foreign data is counted once per element), then the
 * entries kept for one editor and the notes, which are shown but not counted.
 */
export function stepSummary (s: { count: number, incomplete: boolean, groups: readonly EntryGroup[] }): string {
  const shown = (kind: 'appOnly' | 'info'): number =>
    s.groups.filter(g => g.kind === kind).reduce((n, g) => n + g.entries.count, 0)
  const parts = [copy.stepCount(s.count, s.incomplete)]
  const appOnly = shown('appOnly')
  if (appOnly > 0) parts.push(copy.kindCount.appOnly(appOnly))
  const info = shown('info')
  if (info > 0) parts.push(copy.kindCount.info(info))
  return parts.join(', ')
}

/**
 * An entry's line under its group's heading: where the entry's text only
 * repeats the heading, the element alone (or the whole file), so the heading
 * is not repeated on every line.
 */
export const groupedLine = (e: { elementId?: string, fileLevel?: true, text: string }, group: string | undefined): string =>
  group !== undefined && e.text === group ? (e.elementId ?? copy.wholeFile) : entryLine(e)
