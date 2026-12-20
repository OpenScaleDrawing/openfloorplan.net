// Counting what a conversion lost. A step counts its lost and changed
// entries; information is shown and never counted. Data kept for one app only
// is not lost while the file stays in OFP, so a one-step conversion from that
// app shows it uncounted; a two-step conversion through OFP to another app
// does lose it, so step 1 shows it as lost and counts it. Other apps' data
// computed from the file counts once per element. The total is the sum of the
// steps, and is "at least" when any step cannot list everything it loses.

import { fileFormat } from '../../data/file-formats.mjs'
import { common } from '../copy/common.ts'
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
  const twoStep = steps.length === 2
  const out = steps.map((step, i): CountedStep => {
    const sourceNs = i === 0 && twoStep ? fileFormat(step.from).ns : null
    const foreignSeen = new Set<string>()
    let count = 0
    const entries = step.entries.map((e): ShownEntry => {
      let shown: Entry = e
      let counted = false
      if (e.kind === 'appOnly' && sourceNs !== null && e.app === sourceNs) {
        const group = common.dataOnly(fileFormat(step.from).name)
        shown = { ...e, kind: 'lost', group }
        counted = true
      } else if (e.kind === 'lost' && e.key === FOREIGN_KEY && e.elementId !== undefined) {
        counted = !foreignSeen.has(e.elementId)
        foreignSeen.add(e.elementId)
      } else {
        counted = e.kind === 'lost' || e.kind === 'changed'
      }
      if (counted) count++
      return { ...shown, counted }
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
