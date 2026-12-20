// The SimpleDraw converter, loaded only when a conversion needs it.
import { ConversionRefused, simpledraw } from 'ofp:simpledraw'
import { BEST_EFFORT_SECTION, EXPORT_SECTIONS, IMPORT_SECTIONS } from 'ofp:simpledraw/simpledraw/report/format.ts'
import { BEST_EFFORT_CHANGED_KEYS } from 'ofp:simpledraw/simpledraw/report/kinds-best-effort.ts'
import { HEADER_ID } from 'ofp:simpledraw/simpledraw/report/kinds-export.ts'
import type { SdVocabulary } from '../../report/adapters/simpledraw.ts'

export const vocabulary: SdVocabulary = {
  exportSections: EXPORT_SECTIONS,
  changedSection: BEST_EFFORT_SECTION,
  importSections: IMPORT_SECTIONS,
  changedKeys: BEST_EFFORT_CHANGED_KEYS,
  headerId: HEADER_ID,
}

export { ConversionRefused, simpledraw }
