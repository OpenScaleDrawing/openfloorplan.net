// Why a file is refused before any converter runs, in the page's words. Shared
// by the page and the worker, so it stays free of converter code.

import { fileFormat } from '../data/file-formats.mjs'
import { common } from './copy/common.ts'
import { MAX_SIMPLEDRAW_ELEMENTS } from './limits.ts'
import type { Detection } from './detect.ts'
import type { LimitBreach } from './limits.ts'
import type { Failure } from './outcomes.ts'

/** The words for a limit the file went past. */
export function limitText (b: LimitBreach): string {
  switch (b.limit) {
    case 'file-bytes': return common.tooLargeBytes(b.value, b.max)
    // SimpleDraw's own element limit is the only one below the page's.
    case 'elements': return b.max === MAX_SIMPLEDRAW_ELEMENTS
      ? common.editorTooManyElements(fileFormat('simpledraw').name, b.value, b.max)
      : common.tooManyElements(b.value, b.max)
    case 'ring-points': return common.ringTooLong(b.value, b.max)
    case 'total-ring-points': return common.tooManyRingPoints(b.value, b.max)
    // Only SimpleDraw declares a limit on one polygon's points today.
    case 'polygon-points': return common.polygonTooLarge(fileFormat('simpledraw').name, b.value, b.max)
    case 'sh3d-size': return common.sh3dTooLarge(b.max)
  }
}

/** Why a detected file is refused before any converter runs, or undefined if it is read. */
export function readRefusal (d: Detection): { reason: string, failure: Failure } | undefined {
  switch (d.format) {
    case 'ofp-like': return { reason: d.hint === 'no-version' ? common.hintNoVersion : common.hintVersionNotText, failure: { source: 'page', reason: 'none' } }
    case 'ofp-package': return { reason: common.ofpPackage, failure: { source: 'page', reason: 'ofp-package' } }
    case 'gridsnap-bundle': return { reason: common.gridsnapBundle, failure: { source: 'gridsnap-refused' } }
    case 'old-sweethome3d': return { reason: common.oldSweetHome3d, failure: { source: 'sweethome3d-read', error: 'old-sh3d' } }
    case 'none':
      if (d.reason === 'not-json') return { reason: common.notJson, failure: { source: 'page', reason: 'not-json' } }
      if (d.reason === 'unreadable-zip') return { reason: common.unreadableZip, failure: { source: 'sweethome3d-read', error: 'damaged' } }
      return { reason: common.noneOfTheFormats, failure: { source: 'page', reason: 'none' } }
    default: return undefined
  }
}
