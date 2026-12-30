// The viewer's states and how actions move between them. Pure: the page glue
// applies the returned state to the DOM, and sends the returned event, if any,
// after it has done so. Each file gets at most one event; Cancel sends none.
//
// The report link is offered only for faults of the page's own code: the
// renderer's faults, a renderer that throws or gives no drawing, a drawing
// the page cannot parse, or a worker crash. Never for the file's own
// problems, a refusal, or a check that could not run.

import { common } from '../copy/common.ts'
import { viewer as copy } from '../copy/viewer.ts'
import type { ViewerOutcome } from '../events.ts'
import { viewerOffersLink, type Repo, type ErrorKind } from '../report-link.ts'

export interface Verdict {
  valid: boolean
  /** Problems found, counted before capping. */
  problems: number
}

/** Download SVG's own state, beside a shown file. */
export type Download = 'idle' | 'preparing' | 'failed' | 'reread-failed'

export type ViewerLink = { repo: Repo, errorKind: ErrorKind } | null

const RENDERER_LINK: ViewerLink = { repo: 'ofp-converters', errorKind: 'renderer-fault' }

export type ViewerState =
  | { name: 'unsupported' }
  | { name: 'empty' }
  | { name: 'reading', file: string }
  | { name: 'checking', file: string, verdict?: Verdict }
  | { name: 'shown-valid' | 'shown-invalid', file: string, verdict: Verdict, faults: boolean, link: ViewerLink, download: Download }
  | { name: 'too-large-to-show', file: string, verdict: Verdict, download: Download }
  /** The verdict and lists, with no drawing: drawing was stopped by its timer or by Cancel. */
  | { name: 'verdict-only', file: string, verdict: Verdict }
  | { name: 'invalid-no-drawing', file: string, verdict: Verdict }
  | { name: 'other-format', file: string, format: string }
  | { name: 'refused', file: string, reason: string }
  | { name: 'too-slow', file: string }
  | { name: 'render-failed', file: string, verdict?: Verdict, link: ViewerLink }

export type RenderResult = 'drawn' | 'faults' | 'rejected' | 'throw' | 'missing-svg' | 'parsererror' | 'too-large' | 'timeout' | 'cancelled'

export type ViewerAction =
  | { type: 'init', supported: boolean }
  | { type: 'file', name: string }
  | { type: 'refuse', reason: string }
  | { type: 'other-format', format: string }
  | { type: 'check' }
  | { type: 'verdict', verdict: Verdict }
  | { type: 'check-timeout' }
  | { type: 'cancel' }
  | { type: 'crash' }
  | { type: 'render', result: RenderResult }
  | { type: 'download-start' }
  | { type: 'download-done' }
  | { type: 'download-failed', why: 'cancelled' | 'timeout' | 'unreadable' }

export interface ViewerTransition {
  state: ViewerState
  event?: ViewerOutcome
}

export const initialViewer: ViewerState = { name: 'empty' }

const same = (state: ViewerState): ViewerTransition => ({ state })
const drawnOutcome = (v: Verdict): ViewerOutcome => (v.valid ? 'drawn' : 'drawn-with-problems')

export function viewerStep (s: ViewerState, a: ViewerAction): ViewerTransition {
  if (s.name === 'unsupported') return same(s)
  switch (a.type) {
    case 'init':
      return { state: a.supported ? { name: 'empty' } : { name: 'unsupported' } }
    case 'file':
      return { state: { name: 'reading', file: a.name } }
    case 'refuse':
      if (s.name !== 'reading' && s.name !== 'checking') return same(s)
      return { state: { name: 'refused', file: s.file, reason: a.reason }, event: 'rejected' }
    case 'other-format':
      if (s.name !== 'reading') return same(s)
      return { state: { name: 'other-format', file: s.file, format: a.format }, event: 'rejected' }
    case 'check':
      if (s.name !== 'reading') return same(s)
      return { state: { name: 'checking', file: s.file } }
    case 'verdict':
      if (s.name !== 'checking') return same(s)
      return { state: { ...s, verdict: a.verdict } }
    case 'check-timeout':
      if (s.name !== 'checking') return same(s)
      if (s.verdict) return { state: { name: 'verdict-only', file: s.file, verdict: s.verdict }, event: 'rejected' }
      return { state: { name: 'too-slow', file: s.file }, event: 'rejected' }
    case 'cancel':
      if (s.name !== 'checking') return same(s)
      if (s.verdict) return { state: { name: 'verdict-only', file: s.file, verdict: s.verdict } }
      return { state: { name: 'empty' } }
    case 'crash':
      if (s.name !== 'checking') return same(s)
      return { state: { name: 'render-failed', file: s.file, ...(s.verdict ? { verdict: s.verdict } : {}), link: viewerOffersLink('worker-crash') ? RENDERER_LINK : null }, event: 'rejected' }
    case 'render': {
      if (s.name !== 'checking' || !s.verdict) return same(s)
      const v = s.verdict
      switch (a.result) {
        case 'drawn':
        case 'faults': {
          const faults = a.result === 'faults'
          return {
            state: { name: v.valid ? 'shown-valid' : 'shown-invalid', file: s.file, verdict: v, faults, link: faults && viewerOffersLink('renderer-fault') ? RENDERER_LINK : null, download: 'idle' },
            event: drawnOutcome(v),
          }
        }
        case 'too-large':
          return { state: { name: 'too-large-to-show', file: s.file, verdict: v, download: 'idle' }, event: drawnOutcome(v) }
        case 'rejected':
          return { state: { name: 'invalid-no-drawing', file: s.file, verdict: v }, event: 'rejected' }
        case 'throw':
        case 'missing-svg':
        case 'parsererror': {
          const cause = a.result === 'throw' ? 'renderer-throw' : a.result
          return { state: { name: 'render-failed', file: s.file, verdict: v, link: viewerOffersLink(cause) ? RENDERER_LINK : null }, event: 'rejected' }
        }
        case 'timeout':
          return { state: { name: 'verdict-only', file: s.file, verdict: v }, event: 'rejected' }
        case 'cancelled':
          return { state: { name: 'verdict-only', file: s.file, verdict: v } }
      }
    }
    case 'download-start':
      if (!hasDownload(s)) return same(s)
      return { state: { ...s, download: 'preparing' } }
    case 'download-done':
      if (!hasDownload(s)) return same(s)
      return { state: { ...s, download: 'idle' } }
    case 'download-failed':
      if (!hasDownload(s)) return same(s)
      return { state: { ...s, download: a.why === 'unreadable' ? 'reread-failed' : 'failed' } }
  }
}

type WithDownload = Extract<ViewerState, { download: Download }>
const hasDownload = (s: ViewerState): s is WithDownload => 'download' in s

/** The words on the Download SVG button's status, and in the live region, for a download state. */
export function downloadMessage (d: Download): string {
  switch (d) {
    case 'idle': return ''
    case 'preparing': return copy.preparing
    case 'failed': return copy.couldNotPrepare
    case 'reread-failed': return copy.couldNotReread
  }
}

/** The live region's words for a state, or '' for none. */
export function viewerLive (s: ViewerState, version: string): string {
  switch (s.name) {
    case 'unsupported': return copy.browserTooOld
    case 'empty': return ''
    case 'reading': return common.reading(s.file)
    case 'checking': return copy.checking
    case 'shown-valid': return downloadMessage(s.download) || copy.liveValid
    case 'shown-invalid': return downloadMessage(s.download) || copy.liveInvalid(s.verdict.problems)
    case 'too-large-to-show': return downloadMessage(s.download) || common.tooLargeToShow
    // The verdict stays on screen; say it, then why there is no drawing.
    case 'verdict-only': return `${s.verdict.valid ? copy.valid(version) : copy.invalid(version, s.verdict.problems)} ${common.tooComplexToDraw}`
    case 'invalid-no-drawing': return copy.invalid(version, s.verdict.problems)
    case 'other-format': return copy.otherFormat(s.format)
    case 'refused': return s.reason
    case 'too-slow': return copy.tooSlow
    case 'render-failed': return s.verdict ? common.rendererBug : common.viewerBug
  }
}

/** Whether the viewer shows a report link in this state. */
export const viewerLink = (s: ViewerState): ViewerLink =>
  s.name === 'render-failed' || s.name === 'shown-valid' || s.name === 'shown-invalid' ? s.link : null

/** What the viewer does with a detected file: refuse it, name its format, or check it. */
export function viewerDetection (d: { format: string }, names: Record<string, string>): ViewerAction {
  switch (d.format) {
    case 'ofp':
    case 'ofp-like':
      return { type: 'check' }
    case 'simpledraw':
    case 'gridsnap':
    case 'opencalque':
    case 'sweethome3d':
      return { type: 'other-format', format: names[d.format] ?? d.format }
    case 'old-sweethome3d':
      // The converter page refuses it too: say why here, rather than send it there.
      return { type: 'refuse', reason: common.oldSweetHome3d }
    case 'gridsnap-bundle':
      return { type: 'refuse', reason: common.gridsnapBundle }
    case 'ofp-package':
      return { type: 'refuse', reason: common.ofpPackage }
    default:
      return { type: 'refuse', reason: common.notOfp }
  }
}

/** A posted render as the reducer's result; a drawing that will not parse is the page's to find. */
export function renderResultOf (r: { kind: string, list?: { faults: { count: number } } }): RenderResult {
  switch (r.kind) {
    case 'drawn': return r.list && r.list.faults.count > 0 ? 'faults' : 'drawn'
    case 'too-large': return 'too-large'
    case 'rejected': return 'rejected'
    case 'missing-svg': return 'missing-svg'
    default: return 'throw'
  }
}
