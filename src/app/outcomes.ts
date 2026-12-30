// How each error the converter page can meet becomes an outcome, and where its
// report link goes. Errors are told apart by their class and the kind the
// converter gives them, never by their wording.

import type { ErrorKind, Repo } from './report-link.ts'
import type { ConverterKey } from './report/shape.ts'

export type Failure =
  /** The page refused the file before any converter ran. */
  | { source: 'page', reason: 'none' | 'not-json' | 'ofp-package' | 'limit' | 'unreadable' }
  /** The OFP input failed OFP's checks. */
  | { source: 'page', reason: 'invalid-ofp' }
  /** The browser cannot run the page, or cannot read a zipped .sh3d. */
  | { source: 'page', reason: 'browser-too-old' | 'no-deflate-raw' }
  | { source: 'simpledraw-export', kind: string, cause?: string }
  | { source: 'simpledraw-import', kind: string }
  /** OpenCalque's refusal, by the direction that refused. */
  | { source: 'opencalque-refused', direction: 'to-ofp' | 'from-ofp' }
  /** Gridsnap's refusal: a file it cannot read. */
  | { source: 'gridsnap-refused' }
  | { source: 'sweethome3d-read', error: 'not-sh3d' | 'damaged' | 'old-sh3d' | 'too-large' }
  /** Any other throw from a converter, or a malformed result. */
  | { source: 'converter-throw', converter: ConverterKey }
  | { source: 'timeout', converter?: ConverterKey }

export interface Outcome {
  outcome: 'refused' | 'failed'
  /** The report link, or null where none is offered. */
  link: { repo: Repo, errorKind: ErrorKind } | null
}

const REPO_OF: Readonly<Record<ConverterKey, Repo>> = {
  simpledraw: 'ofp-converters',
  gridsnap: 'ofp-labs',
  opencalque: 'ofp-labs',
  sweethome3d: 'ofp-labs',
}

const refused = (repo: Repo): Outcome => ({ outcome: 'refused', link: { repo, errorKind: 'refused' } })
const failed = (repo: Repo, errorKind: ErrorKind): Outcome => ({ outcome: 'failed', link: { repo, errorKind } })

const SD_IMPORT_REFUSED = new Set(['not-json', 'not-an-object', 'no-version', 'too-large', 'too-many-points'])

export function outcomeOf (f: Failure): Outcome {
  switch (f.source) {
    case 'page':
      if (f.reason === 'browser-too-old' || f.reason === 'no-deflate-raw') return { outcome: 'refused', link: null }
      return refused(f.reason === 'invalid-ofp' ? 'OpenFloorPlan' : 'openfloorplan.net')
    case 'simpledraw-export':
      if (f.kind === 'refused' && (f.cause === 'load' || f.cause === 'size')) return refused('ofp-converters')
      if (f.kind === 'refused' && (f.cause === 'ids' || f.cause === 'types' || f.cause === 'values')) return failed('ofp-converters', 'not-convertible')
      return failed('ofp-converters', 'converter-bug')
    case 'simpledraw-import':
      if (SD_IMPORT_REFUSED.has(f.kind)) return refused('ofp-converters')
      if (f.kind === 'value') return failed('ofp-converters', 'not-convertible')
      return failed('ofp-converters', 'converter-bug')
    case 'opencalque-refused':
      return f.direction === 'to-ofp' ? refused('ofp-labs') : failed('ofp-labs', 'converter-bug')
    case 'gridsnap-refused':
    case 'sweethome3d-read':
      return refused('ofp-labs')
    case 'converter-throw':
      return failed(REPO_OF[f.converter], 'converter-bug')
    case 'timeout':
      return failed(f.converter ? REPO_OF[f.converter] : 'openfloorplan.net', 'timeout')
  }
}

/** The error classes the converters export, so that a throw is classified by its class. */
export interface ErrorClasses {
  ConversionRefused: abstract new (...a: never[]) => Error
  /** OpenCalque's two refusals: reading a drawing, and writing one. */
  OpenCalqueToOfpRefused: abstract new (...a: never[]) => Error
  OpenCalqueFromOfpRefused: abstract new (...a: never[]) => Error
  /** Gridsnap's refusal to read a file. */
  GridsnapRefused: abstract new (...a: never[]) => Error
  NotSh3d: abstract new (...a: never[]) => Error
  OldSh3d: abstract new (...a: never[]) => Error
  Damaged: abstract new (...a: never[]) => Error
  TooLarge: abstract new (...a: never[]) => Error
}

/** A converter's throw as a failure. */
export function failureOfThrow (converter: ConverterKey, direction: 'to-ofp' | 'from-ofp', error: unknown, classes: ErrorClasses): Failure {
  if (converter === 'simpledraw' && direction === 'to-ofp' && error instanceof classes.ConversionRefused) {
    const e = error as Error & { kind?: unknown, cause?: unknown }
    return { source: 'simpledraw-export', kind: String(e.kind), ...(typeof e.cause === 'string' ? { cause: e.cause } : {}) }
  }
  if (converter === 'opencalque') {
    if (direction === 'to-ofp' && error instanceof classes.OpenCalqueToOfpRefused) return { source: 'opencalque-refused', direction }
    if (direction === 'from-ofp' && error instanceof classes.OpenCalqueFromOfpRefused) return { source: 'opencalque-refused', direction }
  }
  if (converter === 'gridsnap' && direction === 'to-ofp' && error instanceof classes.GridsnapRefused) return { source: 'gridsnap-refused' }
  if (converter === 'sweethome3d' && direction === 'to-ofp') {
    if (error instanceof classes.OldSh3d) return { source: 'sweethome3d-read', error: 'old-sh3d' }
    if (error instanceof classes.TooLarge) return { source: 'sweethome3d-read', error: 'too-large' }
    if (error instanceof classes.Damaged) return { source: 'sweethome3d-read', error: 'damaged' }
    if (error instanceof classes.NotSh3d) return { source: 'sweethome3d-read', error: 'not-sh3d' }
  }
  return { source: 'converter-throw', converter }
}
