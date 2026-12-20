// The SimpleDraw converter's loss report, mapped into the shared shape. Lines
// are mapped by their section and by the key the converter gives each line,
// never by their wording. A section or line the page does not know is kept
// and counted as changed, and its step is marked incomplete.

import type { Entry, FormatKey, Incomplete, StepResult } from '../shape.ts'

/** A report line as the converter writes it: its text and the ids it counts. */
export interface SdLine {
  text: string
  ids?: string[]
}

/** A report section, with the converter's key and file-level flag for each line, index-aligned with `lines`. */
export interface SdSection {
  title: string
  lines: SdLine[]
  keys?: string[]
  fileLevel?: boolean[]
}

export interface SdReport {
  direction: 'export' | 'import'
  opening: string[]
  sections: SdSection[]
}

/**
 * The converter's own vocabulary: its section titles, the kept-line keys that
 * describe a change to a converted element rather than data kept for
 * SimpleDraw, and the id it gives the drawing's header. The engine passes the
 * converter's exported constants; nothing here copies them.
 */
export interface SdVocabulary {
  exportSections: readonly [lost: string, kept: string]
  /** The best-effort export's third section, present only when it lists something. */
  changedSection: string
  importSections: readonly [repaired: string, lost: string, changed: string]
  changedKeys: ReadonlySet<string>
  headerId: string
}

/**
 * Import keys for an element that is not written to SimpleDraw at all: dropped
 * in repair, not placed, not converted. Every other import line is about part
 * of an element that is still written.
 */
export const SD_WHOLE_ELEMENT_KEYS: ReadonlySet<string> = new Set([
  'missing-property', 'zero-length', 'stair-no-segments', 'opening-no-wall', 'hosted-item-dropped',
  'label-target-dropped', 'dimension-target-dropped', 'head-dropped', 'unknown-shape-kind',
  'label-no-place', 'room-unnamed', 'worktop-unmatched', 'floor-opening-lost', 'views', 'residue-elements-dropped',
  'residue-elements-unusable', 'still-invalid', 'not-converted',
])

/** Import lines about other apps' extension data: the page counts that data itself, from the file. */
export const FOREIGN_EXTENSION_KEYS: ReadonlySet<string> = new Set(['other-extensions', 'file-extensions'])

type Mapped = Entry['kind'] | 'drop'

/**
 * The entries of one line: one per id, with the line's text as their group;
 * one file-level entry for a line with no ids, a `(header)` id, or the
 * file-level flag; never more than one file-level entry per line.
 */
export function lineEntries (base: Omit<Entry, 'text' | 'elementId' | 'fileLevel' | 'group'>, line: SdLine, fileLevel: boolean, headerId: string): Entry[] {
  const ids = Array.isArray(line.ids) ? line.ids : []
  const out: Entry[] = []
  let file = fileLevel || ids.length === 0
  for (const id of ids) {
    if (id === headerId) { file = true; continue }
    out.push({ ...base, elementId: id, text: line.text, group: line.text })
  }
  if (file) out.push({ ...base, fileLevel: true, text: line.text, ...(ids.length ? { group: line.text } : {}) })
  return out
}

function mapSections (report: SdReport, headerId: string, kindOf: (section: string, key: string | undefined) => Mapped | undefined, app?: string):
{ entries: Entry[], incomplete: boolean } {
  const entries: Entry[] = []
  let incomplete = false
  for (const s of report.sections) {
    if (s.lines.length === 0) continue
    const keys = Array.isArray(s.keys) && s.keys.length === s.lines.length ? s.keys : undefined
    if (!keys) incomplete = true
    s.lines.forEach((line, i) => {
      const key = keys?.[i] || undefined
      if (key === undefined) incomplete = true
      let kind = kindOf(s.title, key)
      if (kind === 'drop') return
      if (kind === undefined) { kind = 'changed'; incomplete = true }
      const base: Omit<Entry, 'text'> = { kind }
      if (kind === 'appOnly' && app) base.app = app
      if (key !== undefined) base.key = key
      entries.push(...lineEntries(base, line, s.fileLevel?.[i] === true, headerId))
    })
  }
  return { entries, incomplete }
}

const step = (from: FormatKey, to: FormatKey, entries: Entry[], incomplete: boolean): StepResult => {
  const r: StepResult = { from, to, converter: 'simpledraw', entries, complete: !incomplete, warnings: [] }
  if (incomplete) r.incomplete = 'converter-incomplete' satisfies Incomplete
  return r
}

/** SimpleDraw → OFP. Complete, including under best effort: every element is converted, kept whole and listed, or the conversion fails. */
export function simpledrawExportStep (report: SdReport, v: SdVocabulary): StepResult {
  const [lost, kept] = v.exportSections
  // By key first: a change to a converted element is changed in whichever
  // section the converter lists it.
  const { entries, incomplete } = mapSections(report, v.headerId, (section, key) => {
    if (key !== undefined && v.changedKeys.has(key)) return 'changed'
    if (section === lost) return 'lost'
    if (section === kept) return 'appOnly'
    if (section === v.changedSection) return 'changed'
    return undefined
  }, 'simpledraw')
  return step('simpledraw', 'ofp', entries, incomplete)
}

/** OFP → SimpleDraw. Other apps' extension data is dropped here and counted from the file instead. */
export function simpledrawImportStep (report: SdReport, v: SdVocabulary): StepResult {
  const [repaired, lost, changed] = v.importSections
  const opening: Entry[] = (report.opening ?? []).map(text => ({ kind: 'info', fileLevel: true, text }))
  const { entries, incomplete } = mapSections(report, v.headerId, (section, key) => {
    if (key !== undefined && FOREIGN_EXTENSION_KEYS.has(key)) return 'drop'
    if (section === repaired || section === changed) return 'changed'
    if (section === lost) return 'lost'
    return undefined
  })
  return step('ofp', 'simpledraw', [...opening, ...entries], incomplete)
}
