// The Sweet Home 3D reader's zip lister, for detection: small, and needed for
// every zip whatever its format.
import { listZip } from 'ofp:sweethome3d/read-sh3d.mjs'

const latin1 = (b: Uint8Array): string => String.fromCharCode(...b)

/** A zip's entry names; a directory's ends in `/`. */
export const zipNames = (bytes: Uint8Array): string[] =>
  listZip(bytes).map(e => { const n = latin1(e.name); return e.dir && !n.endsWith('/') ? `${n}/` : n })
