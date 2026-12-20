// The link from an incomplete step to its converter's description of what it
// loses: the description's heading, in the file at the pinned commit.

import { fileFormat } from '../../data/file-formats.mjs'
import { githubSlug } from './slug.ts'
import type { FormatKey } from './shape.ts'

/** The heading for a step, or undefined where the step is complete. */
export function lossesHeading (from: FormatKey, to: FormatKey): { repo: string, path: string, heading: string } | undefined {
  const app = from === 'ofp' ? to : from
  const f = fileFormat(app)
  const heading = from === 'ofp' ? f.losses?.fromOfp : f.losses?.toOfp
  return f.losses && heading ? { repo: f.repo, path: f.losses.path, heading } : undefined
}

export function lossesUrl (from: FormatKey, to: FormatKey, commit: string): string | undefined {
  const h = lossesHeading(from, to)
  if (!h) return undefined
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`not a full commit: ${commit}`)
  return `https://github.com/OpenScaleDrawing/${h.repo}/blob/${commit}/${h.path}#${githubSlug(h.heading)}`
}
