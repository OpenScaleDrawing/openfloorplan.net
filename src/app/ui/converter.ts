// The converter page's states and how actions move between them. Pure: the
// page glue applies the returned state to the DOM, and sends the returned
// event, if any, after it has done so.

import { common } from '../copy/common.ts'
import { converter as copy } from '../copy/converter.ts'
import type { ConverterOutcome } from '../events.ts'
import type { Outcome } from '../outcomes.ts'
import type { FormatKey } from '../report/shape.ts'

export type Link = Outcome['link']

/** What the drawing box holds once a conversion is done. */
export type Drawing =
  | { state: 'drawing' }
  | { state: 'shown', faults: boolean }
  | { state: 'bug', link: Link }
  | { state: 'too-large' }
  | { state: 'too-complex' }

interface Picked { file: string, from: FormatKey, to: FormatKey }

export type ConverterState =
  | { name: 'unsupported' }
  | { name: 'empty' }
  | { name: 'reading', file: string }
  | { name: 'read', file: string, from: FormatKey, to?: FormatKey }
  | { name: 'refused-read', file?: string, reason: string, link: Link }
  | (Picked & { name: 'converting', step: number, steps: number })
  | (Picked & { name: 'done', output: string, drawing: Drawing })
  | (Picked & { name: 'refused' | 'failed', step?: number, reason: string, link: Link })
  | (Picked & { name: 'too-slow', link: Link })

export type ConverterAction =
  | { type: 'init', supported: boolean }
  | { type: 'file', name: string }
  | { type: 'refuse-read', reason: string, link: Link }
  | { type: 'detected', from: FormatKey }
  | { type: 'pick', to: FormatKey }
  | { type: 'convert', steps: number }
  | { type: 'step', n: number }
  | { type: 'converted', output: string }
  | { type: 'convert-failed', outcome: 'refused' | 'failed', step?: number, reason: string, link: Link }
  | { type: 'timeout', link: Link }
  | { type: 'cancel' }
  | { type: 'render', result: 'shown' | 'faults' | 'too-large' | 'too-complex' }
  | { type: 'render-bug', link: Link }

export interface Transition {
  state: ConverterState
  event?: ConverterOutcome
}

export const initialConverter: ConverterState = { name: 'empty' }

const same = (state: ConverterState): Transition => ({ state })

export function converterStep (s: ConverterState, a: ConverterAction): Transition {
  if (s.name === 'unsupported') return same(s)
  switch (a.type) {
    case 'init':
      return { state: a.supported ? { name: 'empty' } : { name: 'unsupported' } }
    case 'file':
      return { state: { name: 'reading', file: a.name } }
    case 'refuse-read':
      if (s.name !== 'reading') return same(s)
      return { state: { name: 'refused-read', file: s.file, reason: a.reason, link: a.link } }
    case 'detected':
      if (s.name !== 'reading') return same(s)
      return { state: { name: 'read', file: s.file, from: a.from } }
    case 'pick':
      if (s.name === 'read' || s.name === 'done' || s.name === 'refused' || s.name === 'failed' || s.name === 'too-slow') {
        if (a.to === s.from) return same(s)
        return { state: { name: 'read', file: s.file, from: s.from, to: a.to } }
      }
      return same(s)
    case 'convert':
      if (s.name === 'read' || s.name === 'refused' || s.name === 'failed' || s.name === 'too-slow') {
        if (s.to === undefined) return same(s)
        return { state: { name: 'converting', file: s.file, from: s.from, to: s.to, step: 1, steps: a.steps } }
      }
      return same(s)
    case 'step':
      if (s.name !== 'converting') return same(s)
      return { state: { ...s, step: a.n } }
    case 'converted':
      if (s.name !== 'converting') return same(s)
      return { state: { name: 'done', file: s.file, from: s.from, to: s.to, output: a.output, drawing: { state: 'drawing' } }, event: 'converted' }
    case 'convert-failed': {
      if (s.name !== 'converting') return same(s)
      const state: ConverterState = {
        name: a.outcome, file: s.file, from: s.from, to: s.to, reason: a.reason, link: a.link,
        ...(a.step !== undefined ? { step: a.step } : {}),
      }
      return { state, event: a.outcome }
    }
    case 'timeout':
      if (s.name !== 'converting') return same(s)
      return { state: { name: 'too-slow', file: s.file, from: s.from, to: s.to, link: a.link }, event: 'failed' }
    case 'cancel':
      if (s.name === 'converting') return { state: { name: 'read', file: s.file, from: s.from, to: s.to } }
      if (s.name === 'done' && s.drawing.state === 'drawing') return { state: { ...s, drawing: { state: 'too-complex' } } }
      return same(s)
    case 'render':
      if (s.name !== 'done' || s.drawing.state !== 'drawing') return same(s)
      return {
        state: {
          ...s,
          drawing: a.result === 'shown' || a.result === 'faults' ? { state: 'shown', faults: a.result === 'faults' } : { state: a.result },
        },
      }
    case 'render-bug':
      if (s.name !== 'done' || s.drawing.state !== 'drawing') return same(s)
      return { state: { ...s, drawing: { state: 'bug', link: a.link } } }
  }
}

/** The converter of the step that is running: a timeout or crash link goes to its repository. */
export function runningConverter (s: { from: FormatKey, to: FormatKey, step: number }): 'simpledraw' | 'opencalque' | 'sweethome3d' {
  return (s.from === 'ofp' || s.step === 2 ? s.to : s.from) as 'simpledraw' | 'opencalque' | 'sweethome3d'
}

/** Whether "to" and Convert are enabled. */
export const canPick = (s: ConverterState): boolean =>
  s.name === 'read' || s.name === 'done' || s.name === 'refused' || s.name === 'failed' || s.name === 'too-slow'
export const canConvert = (s: ConverterState): boolean =>
  (s.name === 'read' && s.to !== undefined) || s.name === 'refused' || s.name === 'failed' || s.name === 'too-slow'

/** The live region's words for a state, or '' for none. */
export function converterLive (s: ConverterState, formatName: (k: FormatKey) => string): string {
  switch (s.name) {
    case 'unsupported': return common.browserTooOld
    case 'empty': return ''
    case 'reading': return common.reading(s.file)
    case 'read': return common.readAs(formatName(s.from))
    case 'refused-read': return s.reason
    case 'converting': return copy.converting(s.step, s.steps)
    case 'done': return copy.ready(s.output)
    case 'refused':
    case 'failed': return s.reason
    case 'too-slow': return copy.tooSlow
  }
}
