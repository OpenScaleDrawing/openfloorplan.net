// The work the file's worker does, as plain functions, so the same code runs
// in the worker and in the site's tests. Each format's converter is loaded
// only when a conversion needs it.
//
// Everything is counted here, on the full lists; lists are capped last,
// just before they cross to the page.

import { fileFormat } from '../../data/file-formats.mjs'
import { common } from '../copy/common.ts'
import { converter as copy } from '../copy/converter.ts'
import { viewer as viewerCopy } from '../copy/viewer.ts'
import { detect, type Detection } from '../detect.ts'
import {
  MAX_ELEMENTS, MAX_HOME_XML_BYTES, MAX_RING_POINTS, MAX_SIMPLEDRAW_ELEMENTS, elementBreach, polygonPoints, fileSizeBreach, ofpElementCount, opencalqueElementCount, ringBreach,
  simpledrawElementCount, sweethome3dElementCount, type LimitBreach,
} from '../limits.ts'
import { outputName } from '../names.ts'
import { failureOfThrow, outcomeOf, type Failure, type Outcome } from '../outcomes.ts'
import { labsStep } from '../report/adapters/labs.ts'
import { SD_WHOLE_ELEMENT_KEYS, simpledrawExportStep, simpledrawImportStep } from '../report/adapters/simpledraw.ts'
import { cap, type Capped } from '../report/caps.ts'
import { countSteps, groupEntries, type EntryGroup } from '../report/count.ts'
import { ELEMENT_LISTS, foreignEntries } from '../report/foreign.ts'
import { lossesUrl } from '../report/losses.ts'
import { MalformedResult, type ConverterKey, type Entry, type FormatKey, type StepResult, type Warning } from '../report/shape.ts'
import { deflateRaw } from '../support.ts'
import { limitText, readRefusal } from '../refusals.ts'
import { runChecks, type CheckResult } from './checks.ts'
import { realRender, renderFor, svgBlob, type RenderFn, type Rendered } from './render.ts'
import { zipNames } from './formats/zip.ts'

const loadSimpleDraw = () => import('./formats/simpledraw.ts')
const loadOpenCalque = () => import('./formats/opencalque.ts')
const loadSweetHome3d = () => import('./formats/sweethome3d.ts')

export const detectFile = (bytes: Uint8Array): Detection => detect(bytes, zipNames)

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

// ---- Converting ----------------------------------------------------------------

export interface Pins { [component: string]: { commit: string, short: string } | undefined }

export interface ConvertInput {
  bytes: Uint8Array
  name: string
  detection: Detection
  to: FormatKey
  pins: Pins
  /** Told when a step starts. */
  onStep?: (n: number) => void
}

export interface CappedStep {
  from: FormatKey
  to: FormatKey
  converter: ConverterKey
  count: number
  incomplete: boolean
  /** Why the step may be incomplete, for its why-line. */
  incompleteReason?: 'converter-incomplete' | 'best-effort'
  complete: boolean
  lossesUrl?: string
  warnings: string[]
  groups: EntryGroup[]
}

export type ConvertResult =
  | {
    status: 'done'
    name: string
    mime: string
    bytes: Uint8Array
    steps: CappedStep[]
    total: number
    atLeast: boolean
    /** The OFP the drawing is made from: the input, or step 1's output. */
    ofpText: string
  }
  | {
    status: 'refused' | 'failed'
    outcome: Outcome
    failure: Failure
    reason: string
    step?: number
    steps: number
    problems?: Capped<string>
    /** The converter's own report text, where it gave one. */
    report?: string
  }

class StepFailure extends Error {
  constructor (readonly failure: Failure, readonly reason: string, readonly extra: { problems?: string[], report?: string } = {}) { super(reason) }
}

const textOf = (b: Uint8Array): string => new TextDecoder().decode(b)
const bytesOf = (s: string): Uint8Array => new TextEncoder().encode(s)

const reasonFor = (f: Failure): string => {
  const o = outcomeOf(f)
  if (f.source === 'page' && f.reason === 'invalid-ofp') return copy.refusedInput
  if (o.link?.errorKind === 'not-convertible') return copy.notConvertible
  if (o.link?.errorKind === 'converter-bug') return copy.converterBug
  return copy.refused
}

const converterOf = (from: FormatKey, to: FormatKey): ConverterKey =>
  (from === 'ofp' ? to : from) as ConverterKey

/** Element ids of an OFP document: levels, views and every element list. */
function elementIds (doc: unknown): Set<string> {
  const ids = new Set<string>()
  if (!isObject(doc)) return ids
  for (const list of ['levels', 'views', ...ELEMENT_LISTS]) {
    const els = doc[list]
    if (Array.isArray(els)) for (const e of els) if (isObject(e) && typeof e.id === 'string') ids.add(e.id)
  }
  return ids
}

/**
 * The elements a step from OFP lists as lost whole: a lost entry about an
 * element the input OFP holds. A lost entry about part of an element, or
 * about the file, does not count.
 */
export function wholeElementsLost (entries: readonly Entry[], ofp: unknown, wholeKeys?: ReadonlySet<string>): Set<string> {
  const ids = elementIds(ofp)
  const whole = (e: Entry): boolean => (wholeKeys ? e.key !== undefined && wholeKeys.has(e.key) : e.kind === 'lost')
  return new Set(entries.filter(e => whole(e) && e.fileLevel !== true && e.elementId !== undefined && ids.has(e.elementId)).map(e => e.elementId!))
}

/** Count and ring limits on an OFP document. */
const ofpBreach = (doc: unknown): LimitBreach | undefined => elementBreach(ofpElementCount(doc)) ?? ringBreach(doc)

/** SimpleDraw's own limits on the OFP it reads: its element limit, and a polygon's rings counted together. */
const sdReadBreach = (doc: unknown): LimitBreach | undefined => {
  const elements = elementBreach(ofpElementCount(doc), MAX_SIMPLEDRAW_ELEMENTS)
  if (elements) return elements
  const n = polygonPoints(doc)
  return n > MAX_RING_POINTS ? { limit: 'polygon-points', value: n, max: MAX_RING_POINTS } : undefined
}

interface StepOut { step: StepResult, out: Uint8Array, ofp?: Record<string, unknown> }

const pinCommit = (pins: Pins, c: 'simpledraw' | 'labs'): string | undefined => pins[c]?.commit

async function toOfpStep (from: FormatKey, bytes: Uint8Array, name: string, text: string | undefined, doc: Record<string, unknown> | undefined, pins: Pins): Promise<StepOut> {
  const conv = converterOf(from, 'ofp')
  try {
    if (from === 'simpledraw') {
      const sd = await loadSimpleDraw()
      try {
        const r = sd.simpledraw.toOfp(text ?? textOf(bytes), { sourceName: name, bestEffort: true })
        return { step: simpledrawExportStep(r.report, sd.vocabulary), out: r.bytes, ofp: r.ofp }
      } catch (e) {
        throw stepThrow('simpledraw', 'to-ofp', e, { ConversionRefused: sd.ConversionRefused })
      }
    }
    if (from === 'opencalque') {
      const oc = await loadOpenCalque()
      try {
        const r = oc.toOfp(doc, { bestEffort: true })
        const commit = pinCommit(pins, 'labs')
        return { step: labsStep('opencalque', 'ofp', 'opencalque', r, commit ? lossesUrl('opencalque', 'ofp', commit) : undefined), out: bytesOf(oc.serialiseOfp(r.ofp)), ofp: r.ofp }
      } catch (e) {
        throw stepThrow('opencalque', 'to-ofp', e, { OpenCalqueToOfpRefused: oc.ToOfpRefused })
      }
    }
    const sh = await loadSweetHome3d()
    let xml: string
    let embedded: number
    try {
      ({ xml, embedded } = await sh.readSh3d(bytes, { maxHomeBytes: MAX_HOME_XML_BYTES }))
    } catch (e) {
      throw stepThrow('sweethome3d', 'to-ofp', e, { NotSh3d: sh.NotSh3d, OldSh3d: sh.OldSh3d, Damaged: sh.Damaged, TooLarge: sh.TooLarge })
    }
    const tags = sweethome3dElementCount(xml)
    if (tags > MAX_ELEMENTS) throw new StepFailure({ source: 'page', reason: 'limit' }, limitText({ limit: 'sh3d-size', value: tags, max: MAX_ELEMENTS }))
    try {
      const r = sh.sh3dToOfp(xml)
      if (!Array.isArray(r.entries)) throw new MalformedResult('entries is not a list')
      const extra = sh.embeddedEntry(embedded)
      const result = { ...r, entries: [...r.entries, ...(extra ? [extra] : [])] }
      const commit = pinCommit(pins, 'labs')
      return { step: labsStep('sweethome3d', 'ofp', 'sweethome3d', result, commit ? lossesUrl('sweethome3d', 'ofp', commit) : undefined), out: bytesOf(sh.serialiseOfp(r.ofp)), ofp: r.ofp }
    } catch (e) {
      throw stepThrow('sweethome3d', 'to-ofp', e, {})
    }
  } catch (e) {
    if (e instanceof StepFailure) throw e
    throw new StepFailure({ source: 'converter-throw', converter: conv }, reasonFor({ source: 'converter-throw', converter: conv }))
  }
}

async function fromOfpStep (to: FormatKey, ofpBytes: Uint8Array, ofp: Record<string, unknown>, name: string, exclude: string[], pins: Pins): Promise<StepOut> {
  const conv = converterOf('ofp', to)
  let step: StepResult
  let out: Uint8Array
  try {
    if (to === 'simpledraw') {
      const sd = await loadSimpleDraw()
      const r = sd.simpledraw.fromOfp(ofpBytes, { sourceName: name })
      if (!r.ok) {
        const f: Failure = { source: 'simpledraw-import', kind: r.kind }
        throw new StepFailure(f, reasonFor(f), { report: r.reportText })
      }
      step = simpledrawImportStep(r.report, sd.vocabulary)
      out = bytesOf(r.text)
    } else if (to === 'opencalque') {
      const oc = await loadOpenCalque()
      try {
        const lists = oc.toOpenCalque(ofp)
        const doc = oc.assemble(lists, oc.docIdFromHash(await sha256Hex(name)))
        step = labsStep('ofp', 'opencalque', 'opencalque', lists)
        out = bytesOf(oc.serialiseOpenCalque(doc))
      } catch (e) {
        throw stepThrow('opencalque', 'from-ofp', e, { OpenCalqueFromOfpRefused: oc.FromOfpRefused })
      }
    } else {
      const sh = await loadSweetHome3d()
      const r = sh.ofpToSh3d(ofp)
      const commit = pinCommit(pins, 'labs')
      step = labsStep('ofp', 'sweethome3d', 'sweethome3d', r, commit ? lossesUrl('ofp', 'sweethome3d', commit) : undefined)
      out = bytesOf(r.xml)
    }
  } catch (e) {
    if (e instanceof StepFailure) throw e
    const f: Failure = { source: 'converter-throw', converter: conv }
    throw new StepFailure(f, reasonFor(f))
  }
  // Other apps' data in the file, counted from the file itself.
  // SimpleDraw's import lists property losses on written elements as lost
  // too; only its keys for an element not written mean the element is gone.
  const wholeKeys = to === 'simpledraw' ? SD_WHOLE_ELEMENT_KEYS : undefined
  const foreign = foreignEntries(ofp, { to, exclude, lost: wholeElementsLost(step.entries, ofp, wholeKeys) })
  return { step: { ...step, entries: [...step.entries, ...foreign] }, out }
}

function stepThrow (converter: ConverterKey, direction: 'to-ofp' | 'from-ofp', e: unknown, classes: Record<string, unknown>): StepFailure {
  if (e instanceof StepFailure) return e
  const never = class extends Error {}
  const f = failureOfThrow(converter, direction, e, {
    ConversionRefused: never, OpenCalqueToOfpRefused: never, OpenCalqueFromOfpRefused: never,
    NotSh3d: never, OldSh3d: never, Damaged: never, TooLarge: never,
    ...classes,
  } as Parameters<typeof failureOfThrow>[3])
  let reason = reasonFor(f)
  if (f.source === 'sweethome3d-read') {
    const limit = (e as { limit?: unknown })?.limit
    reason = f.error === 'too-large' ? common.homeXmlTooLarge(typeof limit === 'number' ? limit : 0)
      : f.error === 'old-sh3d' ? common.oldSweetHome3d : common.unreadableZip
  }
  // The converter's own message, shown beside the page's words.
  const message = f.source === 'simpledraw-export' && e instanceof Error ? e.message : undefined
  return new StepFailure(f, reason, message ? { report: message } : {})
}

async function sha256Hex (text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytesOf(text) as BufferSource)
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('')
}

const warningText = (w: Warning): string =>
  w.kind === 'newer-format' ? copy.newerFormat(w.version ?? NaN, w.known ?? NaN) : copy.migration(w.reason ?? '')

/** A conversion, with every step's report counted and capped. */
export async function convertFile (input: ConvertInput, check: (doc: unknown) => CheckResult = runChecks): Promise<ConvertResult> {
  const d = input.detection
  const from = (d.format === 'ofp' || d.format === 'simpledraw' || d.format === 'opencalque' || d.format === 'sweethome3d') ? d.format : undefined
  const fail = (failure: Failure, reason: string, extra: { step?: number, steps: number, problems?: string[], report?: string }): ConvertResult => {
    const o = outcomeOf(failure)
    return {
      status: o.outcome,
      outcome: o,
      failure,
      reason,
      steps: extra.steps,
      ...(extra.step !== undefined ? { step: extra.step } : {}),
      ...(extra.problems ? { problems: cap(extra.problems, 5) } : {}),
      ...(extra.report ? { report: extra.report } : {}),
    }
  }
  if (!from) {
    const r = readRefusal(d) ?? { reason: common.noneOfTheFormats, failure: { source: 'page', reason: 'none' } as Failure }
    return fail(r.failure, r.reason, { steps: 0 })
  }
  const to = input.to
  if (to === from) throw new Error('the target is the source format')
  const nSteps = from === 'ofp' || to === 'ofp' ? 1 : 2
  const size = fileSizeBreach(input.bytes.length)
  if (size) return fail({ source: 'page', reason: 'limit' }, limitText(size), { steps: nSteps })
  if (d.format === 'sweethome3d' && d.container === 'zip' && !deflateRaw()) {
    return fail({ source: 'page', reason: 'no-deflate-raw' }, common.noDeflateRaw, { steps: nSteps })
  }

  // Pre-checks on the input.
  const doc = 'doc' in d ? d.doc : undefined
  const text = 'text' in d ? d.text : undefined
  const pre = from === 'ofp' ? ofpBreach(doc)
    : from === 'simpledraw' ? elementBreach(simpledrawElementCount(doc), MAX_SIMPLEDRAW_ELEMENTS)
      : from === 'opencalque' ? elementBreach(opencalqueElementCount(doc))
        : d.format === 'sweethome3d' && d.container === 'xml' && sweethome3dElementCount(text ?? '') > MAX_ELEMENTS
          ? { limit: 'sh3d-size', value: sweethome3dElementCount(text ?? ''), max: MAX_ELEMENTS } as LimitBreach : undefined
  if (pre) return fail({ source: 'page', reason: 'limit' }, limitText(pre), { steps: nSteps })

  const steps: StepResult[] = []
  let ofp: Record<string, unknown>
  let ofpBytes: Uint8Array
  let stepN = 1
  try {
    // SimpleDraw's converter limits the OFP it reads as well as the file it writes from.
    if (to === 'simpledraw' && from === 'ofp') {
      const sd = sdReadBreach(doc)
      if (sd) return fail({ source: 'page', reason: 'limit' }, limitText(sd), { steps: nSteps })
    }
    if (from === 'ofp') {
      const c = check(doc)
      if (!c.valid) return fail({ source: 'page', reason: 'invalid-ofp' }, copy.refusedInput, { steps: nSteps, problems: [...c.problems, ...c.info] })
      ofp = doc as Record<string, unknown>
      ofpBytes = bytesOf(text ?? '')
    } else {
      const s1 = await toOfpStep(from, input.bytes, input.name, text, doc, input.pins)
      if (!isObject(s1.ofp)) throw new StepFailure({ source: 'converter-throw', converter: converterOf(from, 'ofp') }, copy.converterBug)
      const breach = ofpBreach(s1.ofp)
      if (breach) throw new StepFailure({ source: 'page', reason: 'limit' }, limitText(breach))
      // SimpleDraw's own limit on what it reads is step 2's.
      const sdRead = to === 'simpledraw' ? sdReadBreach(s1.ofp) : undefined
      if (sdRead) { stepN = 2; throw new StepFailure({ source: 'page', reason: 'limit' }, limitText(sdRead)) }
      const c = check(s1.ofp)
      if (!c.valid) {
        const f: Failure = { source: 'converter-throw', converter: converterOf(from, 'ofp') }
        throw new StepFailure(f, copy.converterBug, { problems: [...c.problems, ...c.info] })
      }
      // In a conversion on to another app, the source app's own data on the
      // intermediate OFP is lost: computed as a one-step conversion from that
      // OFP would compute it, and counted in step 1, once per element. The
      // converter's own "kept for this app" lines are replaced by it.
      if (to !== 'ofp') {
        const ns = fileFormat(from).ns as string
        const own = foreignEntries(s1.ofp, { to, only: [ns] })
        s1.step = { ...s1.step, entries: [...s1.step.entries.filter(e => !(e.kind === 'appOnly' && e.app === ns)), ...own] }
      }
      steps.push(s1.step)
      ofp = s1.ofp
      ofpBytes = s1.out
    }
    let out = ofpBytes
    if (to !== 'ofp') {
      stepN = from === 'ofp' ? 1 : 2
      if (stepN === 2) input.onStep?.(2)
      // SimpleDraw reads step 1's bytes; the others a fresh parse of them.
      const fresh = from === 'ofp' ? ofp : JSON.parse(textOf(ofpBytes)) as Record<string, unknown>
      const exclude = from === 'ofp' ? [] : [fileFormat(from).ns as string]
      const s2 = await fromOfpStep(to, ofpBytes, fresh, input.name, exclude, input.pins)
      steps.push(s2.step)
      out = s2.out
    }
    const counted = countSteps(steps)
    const f = fileFormat(to)
    return {
      status: 'done',
      name: outputName(input.name, from, to),
      mime: f.mime,
      bytes: out,
      steps: counted.steps.map(s => ({
        from: s.step.from,
        to: s.step.to,
        converter: s.step.converter,
        count: s.count,
        incomplete: s.incomplete,
        ...(s.incomplete ? { incompleteReason: s.step.incomplete ?? 'converter-incomplete' } : {}),
        complete: s.step.complete,
        ...(s.step.lossesUrl ? { lossesUrl: s.step.lossesUrl } : {}),
        warnings: s.step.warnings.map(warningText),
        groups: groupEntries(s.entries),
      })),
      total: counted.total,
      atLeast: counted.atLeast,
      ofpText: textOf(ofpBytes),
    }
  } catch (e) {
    if (e instanceof StepFailure) return fail(e.failure, e.reason, { step: stepN, steps: nSteps, ...e.extra })
    const f: Failure = { source: 'converter-throw', converter: converterOf(from, to) }
    return fail(f, copy.converterBug, { step: stepN, steps: nSteps })
  }
}

// ---- Checking and drawing ------------------------------------------------------------

export interface CheckPosted {
  valid: boolean
  problemCount: number
  problems: Capped<string>
  info: string[]
  warnings: Capped<string>
  ran: CheckResult['ran']
}

/** The viewer's check job: the limits first, then OFP's checks. */
export function checkFile (doc: unknown): { refused: string } | CheckPosted {
  const breach = ofpBreach(doc)
  if (breach) return { refused: limitText(breach) }
  const c = runChecks(doc)
  return { valid: c.valid, problemCount: c.problems.length, problems: cap(c.problems), info: c.info, warnings: cap(c.warnings), ran: c.ran }
}

export interface RenderPosted {
  kind: Rendered['kind']
  svg?: string
  length?: number
  list?: { groups: Record<string, Capped<unknown>>, faults: Capped<unknown>, count: number, atLeast: boolean }
}

/** A render job's result as it crosses to the page: the SVG only under the cap. */
export function renderPosted (input: string | object, view: string | null | undefined, fn: RenderFn = realRender): RenderPosted {
  const r = renderFor(input, { view, hairline: 'non-scaling' }, fn)
  if (r.kind === 'throw') return { kind: 'throw' }
  const list = {
    groups: Object.fromEntries(Object.entries(r.list.groups).map(([k, v]) => [k, cap(v)])),
    faults: cap(r.list.faults),
    count: r.list.count,
    atLeast: r.list.atLeast,
  }
  if (r.kind === 'drawn') return { kind: 'drawn', svg: r.svg, list }
  if (r.kind === 'too-large') return { kind: 'too-large', length: r.length, list }
  return { kind: r.kind, list }
}

export const downloadSvg = (input: string | object, fn: RenderFn = realRender): Blob | undefined => svgBlob(input, fn)

export const notOfpReason = (d: Detection): string | undefined => {
  if (d.format === 'simpledraw' || d.format === 'opencalque' || d.format === 'sweethome3d') return viewerCopy.otherFormat(fileFormat(d.format).name)
  return undefined
}
