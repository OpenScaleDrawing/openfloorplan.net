// Counting what a conversion lost. A step counts its lost and changed
// entries; information, and data kept for one app only, are shown and never
// counted. Other apps' data computed from an OFP file (report/foreign.ts)
// counts once per element: in a step from OFP, and, in a two-step
// conversion, the source app's own data on the intermediate OFP, in step 1
// (engine/pipeline.ts). The total is the sum of the steps, and is "at least"
// when any step cannot list everything it loses.

import { cap, type Capped } from './caps.ts'
import { FOREIGN_KEY } from './foreign.ts'
import type { Entry, Kind, StepResult } from './shape.ts'

export interface ShownEntry extends Entry {
  counted: boolean
}

export interface CountedStep {
  step: StepResult
  count: number
  incomplete: boolean
  entries: ShownEntry[]
}

export interface Counted {
  steps: CountedStep[]
  total: number
  atLeast: boolean
}

export function countSteps (steps: readonly StepResult[]): Counted {
  const out = steps.map((step): CountedStep => {
    const foreignSeen = new Set<string>()
    let count = 0
    const entries = step.entries.map((e): ShownEntry => {
      let counted: boolean
      if (e.kind === 'lost' && e.key === FOREIGN_KEY) {
        // Once per element; the file's own extensions count as one, however many apps they hold.
        const id = e.elementId ?? '\u0000file'
        counted = !foreignSeen.has(id)
        foreignSeen.add(id)
      } else {
        counted = e.kind === 'lost' || e.kind === 'changed'
      }
      if (counted) count++
      return { ...e, counted }
    })
    const incomplete = !step.complete || step.incomplete !== undefined
    return { step, count, incomplete, entries }
  })
  return {
    steps: out,
    total: out.reduce((n, s) => n + s.count, 0),
    atLeast: out.some(s => s.incomplete),
  }
}

export interface EntryGroup {
  kind: Kind
  /** The group's shared text, or undefined for the kind's ungrouped entries. */
  group?: string
  entries: Capped<ShownEntry>
}

/**
 * A step's entries grouped for the page, by kind and then by group, in the
 * order each group first appears; each group capped for posting.
 */
export function groupEntries (entries: readonly ShownEntry[]): EntryGroup[] {
  const order: Kind[] = ['lost', 'changed', 'appOnly', 'info']
  const groups = new Map<string, { kind: Kind, group?: string, list: ShownEntry[] }>()
  for (const e of entries) {
    const k = `${e.kind}\u0000${e.group ?? ''}`
    let g = groups.get(k)
    if (!g) { g = { kind: e.kind, group: e.group, list: [] }; groups.set(k, g) }
    g.list.push(e)
  }
  return [...groups.values()]
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
    .map(g => ({ kind: g.kind, ...(g.group !== undefined ? { group: g.group } : {}), entries: cap(g.list) }))
}
