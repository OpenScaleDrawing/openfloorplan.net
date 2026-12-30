// What a dropped file is. Detection reads only positive marks: a file that
// carries none of them is none of the formats, however it is named.
//
// Text is decoded as UTF-8, non-fatally, with one leading byte-order mark
// stripped. The same decoded text then feeds the checks and the renderer, as
// the renderer itself reads its input.

export type OfpLikeHint = 'version-not-text' | 'no-version'

export type Detection =
  | { format: 'ofp', text: string, doc: Record<string, unknown> }
  | { format: 'ofp-like', hint: OfpLikeHint, text: string, doc: Record<string, unknown> }
  | { format: 'simpledraw', text: string, doc: Record<string, unknown> }
  | { format: 'gridsnap', text: string, doc: Record<string, unknown> }
  | { format: 'gridsnap-bundle' }
  | { format: 'opencalque', text: string, doc: Record<string, unknown> }
  | { format: 'sweethome3d', container: 'xml', text: string }
  | { format: 'sweethome3d', container: 'zip' }
  | { format: 'old-sweethome3d' }
  | { format: 'ofp-package' }
  | { format: 'none', reason: 'not-json' | 'unrecognised' | 'unreadable-zip' }

/** The names of a zip's entries, as the Sweet Home 3D reader lists them. Throws on a zip it cannot read. */
export type ListZip = (bytes: Uint8Array) => readonly string[]

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

/** The file's text: UTF-8, invalid bytes as U+FFFD, one leading BOM removed. */
export function decodeText (bytes: Uint8Array): string {
  const text = new TextDecoder('utf-8', { fatal: false, ignoreBOM: true }).decode(bytes)
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

/** A zip starts with a local file header, or is an empty archive's end record. */
export const isZip = (b: Uint8Array): boolean =>
  b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b &&
  ((b[2] === 0x03 && b[3] === 0x04) || (b[2] === 0x05 && b[3] === 0x06))

/** The positive marks of a zip, by its entry names. */
export function detectZip (names: readonly string[]): Detection {
  const files = names.filter(n => !n.endsWith('/'))
  if (files.includes('Home.xml')) return { format: 'sweethome3d', container: 'zip' }
  if (files.includes('Home')) return { format: 'old-sweethome3d' }
  if (files.includes('document.json')) return { format: 'gridsnap-bundle' }
  if (files.some(n => n.toLowerCase().endsWith('.ofp.json'))) return { format: 'ofp-package' }
  return { format: 'none', reason: 'unrecognised' }
}

/** The name of an XML document's root element, or undefined if the text is not XML-shaped. */
export function xmlRootName (text: string): string | undefined {
  let i = 0
  const n = text.length
  for (;;) {
    while (i < n && /\s/.test(text[i])) i++
    if (text[i] !== '<') return undefined
    if (text.startsWith('<?', i)) {
      const end = text.indexOf('?>', i + 2)
      if (end === -1) return undefined
      i = end + 2
    } else if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4)
      if (end === -1) return undefined
      i = end + 3
    } else if (text.startsWith('<!', i)) {
      const end = text.indexOf('>', i + 2)
      if (end === -1) return undefined
      i = end + 1
    } else {
      const m = /^<([A-Za-z_][\w.:-]*)/.exec(text.slice(i, i + 256))
      return m ? m[1] : undefined
    }
  }
}

const isPair = (v: unknown): boolean =>
  Array.isArray(v) && v.length === 2 && v.every(x => typeof x === 'number')

const isIdList = (v: unknown): boolean =>
  Array.isArray(v) && v.length > 0 && v.every(e => isObject(e) && typeof e.id === 'string')

/** SimpleDraw's mark: a data object, numeric width and height, and no openfloorplan key. */
export const isSimpleDraw = (doc: Record<string, unknown>): boolean =>
  isObject(doc.data) && typeof doc.width === 'number' && typeof doc.height === 'number' &&
  !Object.hasOwn(doc, 'openfloorplan')

/**
 * Gridsnap's mark: a numeric version and a list of floors, one at least, each
 * with a list of walls. No openfloorplan key.
 */
export const isGridsnap = (doc: Record<string, unknown>): boolean =>
  typeof doc.version === 'number' && Array.isArray(doc.floors) && doc.floors.length > 0 &&
  doc.floors.every(f => isObject(f) && Array.isArray(f.walls)) && !Object.hasOwn(doc, 'openfloorplan')

/**
 * Whether a JSON object looks like OFP without a usable version, and which
 * hint the page gives. Defined positively, so that other JSON is not taken
 * for a broken OFP file.
 */
export function ofpLikeHint (doc: Record<string, unknown>): OfpLikeHint | undefined {
  if (Object.hasOwn(doc, 'openfloorplan')) {
    return typeof doc.openfloorplan === 'string' ? undefined : 'version-not-text'
  }
  if (!['walls', 'levels', 'rooms'].some(k => isIdList(doc[k]))) return undefined
  const wallMark = Array.isArray(doc.walls) && doc.walls.some(w => isObject(w) && isPair(w.start) && isPair(w.end))
  const viewMark = Array.isArray(doc.views) || typeof doc.defaultView === 'string'
  return wallMark || viewMark ? 'no-version' : undefined
}

/** Detection of decoded text that is not a zip. */
export function detectText (text: string): Detection {
  let doc: unknown
  try {
    doc = JSON.parse(text)
  } catch {
    return xmlRootName(text) === 'home'
      ? { format: 'sweethome3d', container: 'xml', text }
      : { format: 'none', reason: 'not-json' }
  }
  if (!isObject(doc)) return { format: 'none', reason: 'unrecognised' }
  if (typeof doc.openfloorplan === 'string') return { format: 'ofp', text, doc }
  if (doc.format === 'opencalque') return { format: 'opencalque', text, doc }
  if (isGridsnap(doc)) return { format: 'gridsnap', text, doc }
  if (isSimpleDraw(doc)) return { format: 'simpledraw', text, doc }
  const hint = ofpLikeHint(doc)
  if (hint) return { format: 'ofp-like', hint, text, doc }
  return { format: 'none', reason: 'unrecognised' }
}

/** Detection of a file's bytes. A zip is listed with the Sweet Home 3D reader's own lister. */
export function detect (bytes: Uint8Array, listZip: ListZip): Detection {
  if (isZip(bytes)) {
    let names: readonly string[]
    try {
      names = listZip(bytes)
    } catch {
      return { format: 'none', reason: 'unreadable-zip' }
    }
    return detectZip(names)
  }
  return detectText(decodeText(bytes))
}
