// The page's limits, and the counts they are checked against. Every count here
// is defensive: on a malformed file it counts what it can and never throws,
// because it runs before OFP's checks have said anything about the file.

export const MAX_FILE_BYTES = 20_000_000
export const MAX_HOME_XML_BYTES = 20_000_000
/**
 * Elements a file may hold, in every format but SimpleDraw. Set by
 * measurement: at the limit, a plan of walls, furniture and openings is read,
 * checked and drawn (its drawing then too large to show) with 20% margin under
 * a quarter of the time limit. 25,000 missed that margin one run in three.
 */
export const MAX_ELEMENTS = 20_000
/**
 * Elements a SimpleDraw file may hold. The SimpleDraw converter's work grows
 * faster than its input, so its files have a lower limit of their own: at it,
 * a conversion fits the time limit with room for a slower phone. Real
 * SimpleDraw files hold a few hundred elements.
 */
export const MAX_SIMPLEDRAW_ELEMENTS = 5_000
export const TIME_LIMIT_MS = 30_000
/**
 * Characters of SVG put into the page. Set by measurement: a drawing at the
 * cap is inserted without holding the page still for more than 1.6 s (2 s
 * with 20% margin).
 */
export const MAX_SVG_CHARS = 5_000_000
/** Points in any one ring: the renderer's own cap, and the SimpleDraw converter's. */
export const MAX_RING_POINTS = 5_000
/** Ring points in the whole file: the renderer's own cap. */
export const MAX_TOTAL_RING_POINTS = 50_000

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

// The entries of every list a JSON object holds, as the SimpleDraw converter
// counts them: an OFP file's top-level lists, or a SimpleDraw file's `data`.
const listEntries = (lists: unknown): number => {
  if (!isObject(lists)) return 0
  let n = 0
  for (const v of Object.values(lists)) if (Array.isArray(v)) n += v.length
  return n
}

/** Elements in an OFP document. */
export const ofpElementCount = (doc: unknown): number => listEntries(doc)

/** Elements in a SimpleDraw file. */
export const simpledrawElementCount = (doc: unknown): number => (isObject(doc) ? listEntries(doc.data) : 0)

/** Elements in a Gridsnap file: the entries of every list on every floor. */
export const gridsnapElementCount = (doc: unknown): number =>
  isObject(doc) && Array.isArray(doc.floors) ? doc.floors.reduce((n: number, f: unknown) => n + listEntries(f), 0) : 0

/** Nodes in an OpenCalque document. */
export const opencalqueElementCount = (doc: unknown): number =>
  isObject(doc) && isObject(doc.nodes) ? Object.keys(doc.nodes).length : 0

/**
 * Start tags in Sweet Home 3D XML: a coarse count, taken before the file is
 * parsed, so that a huge file is refused before the converter reads it. The
 * OFP the conversion writes is counted again.
 */
export function sweethome3dElementCount (xml: string): number {
  let n = 0
  for (let i = xml.indexOf('<'); i !== -1; i = xml.indexOf('<', i + 1)) {
    const c = xml.charCodeAt(i + 1)
    if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) n++
  }
  return n
}

export interface RingPoints {
  /** The most points in any one ring. */
  longest: number
  /** All ring points in the file. */
  total: number
  /** Where the longest ring is, as OFP's checks name it. */
  at?: string
}

/**
 * The rings OFP's ring check walks, in its order: views' bounds, levels'
 * footprints, polygon shapes, then the polygons of areas, floor openings,
 * worktops and rooms' derived outlines. Each outer ring and each hole is a
 * ring of its own.
 */
export function ringPoints (doc: unknown): RingPoints {
  const out: RingPoints = { longest: 0, total: 0 }
  if (!isObject(doc)) return out
  const ring = (at: string, r: unknown): void => {
    if (!Array.isArray(r)) return
    out.total += r.length
    if (r.length > out.longest) { out.longest = r.length; out.at = at }
  }
  const polygon = (at: string, p: unknown): void => {
    if (!isObject(p)) return
    ring(`${at}.outer`, p.outer)
    if (Array.isArray(p.holes)) p.holes.forEach((h, i) => ring(`${at}.holes[${i}]`, h))
  }
  const each = (list: string, fn: (el: Record<string, unknown>) => void): void => {
    const els = doc[list]
    if (!Array.isArray(els)) return
    for (const el of els) if (isObject(el)) fn(el)
  }
  each('views', v => ring(`views/${String(v.id)}.bounds`, v.bounds))
  each('levels', l => ring(`levels/${String(l.id)}.footprint`, l.footprint))
  each('shapes', s => { if (s.kind === 'polygon') polygon(`shapes/${String(s.id)}`, s) })
  each('areas', a => polygon(`areas/${String(a.id)}.polygon`, a.polygon))
  each('floorOpenings', f => polygon(`floorOpenings/${String(f.id)}.polygon`, f.polygon))
  each('worktops', w => polygon(`worktops/${String(w.id)}.polygon`, w.polygon))
  each('rooms', r => polygon(`rooms/${String(r.id)}.derived.polygon`, isObject(r.derived) ? r.derived.polygon : undefined))
  return out
}

/**
 * The most points in any one polygon, its outer ring and holes counted
 * together: how the SimpleDraw converter limits the OFP it reads.
 */
export function polygonPoints (doc: unknown): number {
  if (!isObject(doc)) return 0
  let most = 0
  const len = (r: unknown): number => (Array.isArray(r) ? r.length : 0)
  const poly = (p: unknown): void => {
    if (!isObject(p)) return
    const n = len(p.outer) + (Array.isArray(p.holes) ? p.holes.reduce((a: number, h: unknown) => a + len(h), 0) : 0)
    if (n > most) most = n
  }
  const each = (list: string, fn: (el: Record<string, unknown>) => void): void => {
    const els = doc[list]
    if (Array.isArray(els)) for (const el of els) if (isObject(el)) fn(el)
  }
  each('views', v => { if (len(v.bounds) > most) most = len(v.bounds) })
  each('levels', l => { if (len(l.footprint) > most) most = len(l.footprint) })
  each('shapes', sh => { if (sh.kind === 'polygon') poly(sh) })
  for (const list of ['areas', 'floorOpenings', 'worktops']) each(list, el => poly(el.polygon))
  each('rooms', r => poly(isObject(r.derived) ? r.derived.polygon : undefined))
  return most
}

export type LimitBreach =
  | { limit: 'file-bytes', value: number, max: number }
  | { limit: 'elements', value: number, max: number }
  | { limit: 'ring-points', value: number, max: number, at?: string }
  | { limit: 'total-ring-points', value: number, max: number }
  /** SimpleDraw's: one polygon's outer ring and holes together. */
  | { limit: 'polygon-points', value: number, max: number }
  /** Sweet Home 3D's coarse size: start tags in its Home.xml, before it is read. */
  | { limit: 'sh3d-size', value: number, max: number }

/** The file's size against the page's limit, checked before the file is read. */
export const fileSizeBreach = (bytes: number): LimitBreach | undefined =>
  bytes > MAX_FILE_BYTES ? { limit: 'file-bytes', value: bytes, max: MAX_FILE_BYTES } : undefined

export const elementBreach = (count: number, max = MAX_ELEMENTS): LimitBreach | undefined =>
  count > max ? { limit: 'elements', value: count, max } : undefined

/** An OFP document's rings against both ring limits; checked before OFP's checks run. */
export function ringBreach (doc: unknown): LimitBreach | undefined {
  const r = ringPoints(doc)
  if (r.longest > MAX_RING_POINTS) return { limit: 'ring-points', value: r.longest, max: MAX_RING_POINTS, at: r.at }
  if (r.total > MAX_TOTAL_RING_POINTS) return { limit: 'total-ring-points', value: r.total, max: MAX_TOTAL_RING_POINTS }
  return undefined
}

/** A chosen file, admitted or refused on its size alone, before any of it is read. */
export const admitFile = (file: { size: number }): LimitBreach | undefined => fileSizeBreach(file.size)
