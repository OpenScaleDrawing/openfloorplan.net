// The visit counter's events: one per file, as a whole object built from fixed
// lists. The counter may be absent (every Preview, a blocker) or may throw;
// neither can stop the page, because the call is made after the page has
// moved to its new state, and is guarded.

import type { FormatKey } from './report/shape.ts'

export type ConverterOutcome = 'converted' | 'refused' | 'failed'
export type ViewerOutcome = 'drawn' | 'drawn-with-problems' | 'rejected'

export interface CounterEvent {
  path: string
  title: string
  event: true
}

const FORMATS: readonly FormatKey[] = ['ofp', 'simpledraw', 'gridsnap', 'opencalque', 'sweethome3d']
const CONVERTER: readonly ConverterOutcome[] = ['converted', 'refused', 'failed']
const VIEWER: readonly ViewerOutcome[] = ['drawn', 'drawn-with-problems', 'rejected']

const event = (path: string): CounterEvent => ({ path, title: path, event: true })

export function converterEvent (from: FormatKey, to: FormatKey, outcome: ConverterOutcome): CounterEvent {
  if (!FORMATS.includes(from) || !FORMATS.includes(to) || !CONVERTER.includes(outcome)) throw new Error('unknown event')
  return event(`convert-${from}-${to}-${outcome}`)
}

export function viewerEvent (outcome: ViewerOutcome): CounterEvent {
  if (!VIEWER.includes(outcome)) throw new Error('unknown event')
  return event(`view-${outcome}`)
}

type Counter = { count?: (e: CounterEvent) => unknown } | undefined

const pageCounter = (): Counter =>
  (globalThis as { goatcounter?: Counter }).goatcounter

/** Sends an event; a missing or throwing counter is ignored. */
export function sendEvent (e: CounterEvent, counter: () => Counter = pageCounter): void {
  try {
    counter()?.count?.(e)
  } catch {}
}

/** Sends at most one event for each file. */
export class EventGate {
  private sent = new WeakSet<object>()
  constructor (private readonly send: (e: CounterEvent) => void = e => sendEvent(e)) {}

  /** Sends the event unless one was sent for this file; says whether it sent. */
  once (file: object, e: CounterEvent): boolean {
    if (this.sent.has(file)) return false
    this.sent.add(file)
    this.send(e)
    return true
  }
}
