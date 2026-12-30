// The Gridsnap, OpenCalque and Sweet Home 3D converters emit the shared entry shape
// themselves. It is checked here, an entry of a kind the page does not know is
// kept as changed on an incomplete step, and on a step from OFP their lines
// about other apps' extension data are dropped by key: the page counts that
// data itself, from the file.

import { FOREIGN_EXTENSION_KEYS } from './simpledraw.ts'
import { isKind, MalformedResult, readEntries, readWarnings, type ConverterKey, type Entry, type FormatKey, type StepResult } from '../shape.ts'

export function labsStep (from: FormatKey, to: FormatKey, converter: Exclude<ConverterKey, 'simpledraw'>, result: unknown, lossesUrl?: string): StepResult {
  if (result === null || typeof result !== 'object') throw new MalformedResult('the result is not an object')
  const r = result as Record<string, unknown>
  if (typeof r.complete !== 'boolean') throw new MalformedResult('complete is not true or false')
  const warnings = readWarnings(r.warnings)
  let unknown = false
  const entries: Entry[] = []
  for (const e of readEntries(r.entries)) {
    if (from === 'ofp' && e.key !== undefined && FOREIGN_EXTENSION_KEYS.has(e.key)) continue
    if (!isKind(e.kind)) { unknown = true; entries.push({ ...e, kind: 'changed' }); continue }
    entries.push(e)
  }
  const step: StepResult = { from, to, converter, entries, complete: r.complete && !unknown, warnings }
  if (unknown) step.incomplete = 'converter-incomplete'
  else if (!r.complete) step.incomplete = warnings.length ? 'best-effort' : 'converter-incomplete'
  if (!r.complete && lossesUrl) step.lossesUrl = lossesUrl
  return step
}
