// The name a converted file is downloaded under: the input's name with its
// format's ending replaced by the target's. When that would be the input's own
// name, the target's key goes before the ending, as the SimpleDraw converter
// names its output (`plan.json` read as OFP becomes `plan.simpledraw.json`).

import { fileFormat } from '../data/file-formats.mjs'
import type { FormatKey } from './report/shape.ts'

/** The name without its format's ending. Endings are matched without regard to case. */
export function baseOf (name: string, format: FormatKey): string {
  const lower = name.toLowerCase()
  for (const ext of fileFormat(format).extensions) {
    if (lower.endsWith(ext)) return name.slice(0, name.length - ext.length)
  }
  return name
}

export function outputName (inputName: string, from: FormatKey, to: FormatKey): string {
  const base = baseOf(inputName, from) || 'plan'
  const ext = fileFormat(to).extension
  const name = `${base}${ext}`
  if (name.toLowerCase() !== inputName.toLowerCase()) return name
  return `${base}.${to}${ext}`
}

/** The viewer's Download SVG name. */
export const svgName = (inputName: string): string => `${baseOf(inputName, 'ofp') || 'plan'}.svg`
