// The shared report shape: what each conversion step lost, changed or kept for
// one app only, as entries a page can count and group. The converters' own
// reports are mapped into it by the adapters; the POCs emit it themselves, and
// it is checked here, because a malformed result is a converter bug, not
// something to show.

export type FormatKey = 'ofp' | 'simpledraw' | 'gridsnap' | 'opencalque' | 'sweethome3d'
export type ConverterKey = 'simpledraw' | 'gridsnap' | 'opencalque' | 'sweethome3d'

export type Kind = 'lost' | 'changed' | 'appOnly' | 'info'
export const KINDS: readonly Kind[] = ['lost', 'changed', 'appOnly', 'info']

export interface Entry {
  kind: Kind
  /** For appOnly entries, and for foreign data: the app (extension namespace) the data belongs to. */
  app?: string
  elementId?: string
  fileLevel?: true
  text: string
  /** The shared text of entries split from one line or list. */
  group?: string
  /** The converter's own key for the line the entry came from. */
  key?: string
}

export interface Warning {
  kind: 'newer-format' | 'migration'
  version?: number
  known?: number
  reason?: string
}

export type Incomplete = 'converter-incomplete' | 'best-effort'

export interface StepResult {
  from: FormatKey
  to: FormatKey
  converter: ConverterKey
  entries: Entry[]
  complete: boolean
  incomplete?: Incomplete
  warnings: Warning[]
  lossesUrl?: string
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)
const optString = (v: unknown): boolean => v === undefined || typeof v === 'string'
const optNumber = (v: unknown): boolean => v === undefined || (typeof v === 'number' && Number.isFinite(v))

/** Thrown when a converter's result is not the shape the page reads. */
export class MalformedResult extends Error {
  constructor (what: string) {
    super(`the converter returned a malformed result: ${what}`)
    this.name = 'MalformedResult'
  }
}

/**
 * An entry as a converter emitted it. Its kind is not checked here: an
 * unknown kind is kept, by the adapters, as a changed entry on an incomplete
 * step.
 */
export function readEntry (v: unknown, at: string): Entry & { kind: string } {
  if (!isObject(v)) throw new MalformedResult(`${at} is not an object`)
  if (typeof v.kind !== 'string') throw new MalformedResult(`${at}.kind is not text`)
  if (typeof v.text !== 'string') throw new MalformedResult(`${at}.text is not text`)
  for (const k of ['app', 'elementId', 'group', 'key'] as const) {
    if (!optString(v[k])) throw new MalformedResult(`${at}.${k} is not text`)
  }
  if (v.fileLevel !== undefined && v.fileLevel !== true) throw new MalformedResult(`${at}.fileLevel is not true`)
  if (v.fileLevel === undefined && v.elementId === undefined) throw new MalformedResult(`${at} has neither an element nor fileLevel`)
  const e: Entry & { kind: string } = { kind: v.kind as Kind, text: v.text }
  if (v.app !== undefined) e.app = v.app as string
  if (v.elementId !== undefined) e.elementId = v.elementId as string
  if (v.fileLevel === true) e.fileLevel = true
  if (v.group !== undefined) e.group = v.group as string
  if (v.key !== undefined) e.key = v.key as string
  return e
}

export function readEntries (v: unknown, at = 'entries'): (Entry & { kind: string })[] {
  if (!Array.isArray(v)) throw new MalformedResult(`${at} is not a list`)
  return v.map((e, i) => readEntry(e, `${at}[${i}]`))
}

export function readWarnings (v: unknown, at = 'warnings'): Warning[] {
  if (v === undefined) return []
  if (!Array.isArray(v)) throw new MalformedResult(`${at} is not a list`)
  return v.map((w, i) => {
    const here = `${at}[${i}]`
    if (!isObject(w)) throw new MalformedResult(`${here} is not an object`)
    if (w.kind !== 'newer-format' && w.kind !== 'migration') throw new MalformedResult(`${here}.kind is unknown`)
    if (!optNumber(w.version) || !optNumber(w.known)) throw new MalformedResult(`${here} has a version that is not a number`)
    if (!optString(w.reason)) throw new MalformedResult(`${here}.reason is not text`)
    const out: Warning = { kind: w.kind }
    if (w.version !== undefined) out.version = w.version as number
    if (w.known !== undefined) out.known = w.known as number
    if (w.reason !== undefined) out.reason = w.reason as string
    return out
  })
}

export const isKind = (k: string): k is Kind => (KINDS as readonly string[]).includes(k)
