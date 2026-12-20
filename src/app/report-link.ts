// The "report this" link: a new GitHub issue in the repository whose code
// gave the error. Its text is built only from fixed values and the pinned
// commits, so nothing from the visitor's file can reach it; the visitor
// pastes the message, and attaches the file if they choose.

import { common } from './copy/common.ts'
import type { FormatKey } from './report/shape.ts'

export const REPOS = ['openfloorplan.net', 'OpenFloorPlan', 'ofp-converters', 'ofp-labs'] as const
export type Repo = typeof REPOS[number]

export const ERROR_KINDS = ['refused', 'not-convertible', 'converter-bug', 'renderer-fault', 'timeout'] as const
export type ErrorKind = typeof ERROR_KINDS[number]

const FORMATS: readonly FormatKey[] = ['ofp', 'simpledraw', 'opencalque', 'sweethome3d']
const COMPONENTS = ['spec', 'renderer', 'simpledraw', 'labs'] as const
export type Component = typeof COMPONENTS[number]

export interface ReportLinkInput {
  repo: Repo
  page: 'converter' | 'viewer'
  errorKind: ErrorKind
  from?: FormatKey
  to?: FormatKey
  step?: { n: number, of: number }
  /** The short commit of each component the page used. */
  pins: Partial<Record<Component, string>>
}

const oneOf = <T extends string>(list: readonly T[], v: unknown, what: string): T => {
  if (!(list as readonly unknown[]).includes(v)) throw new Error(`report link: unknown ${what}`)
  return v as T
}

export function reportLink (input: ReportLinkInput): string {
  const repo = oneOf(REPOS, input.repo, 'repository')
  const page = oneOf(['converter', 'viewer'] as const, input.page, 'page')
  const errorKind = oneOf(ERROR_KINDS, input.errorKind, 'error kind')
  const lines = [`page: ${page}`]
  if (input.from !== undefined) lines.push(`from: ${oneOf(FORMATS, input.from, 'format')}`)
  if (input.to !== undefined) lines.push(`to: ${oneOf(FORMATS, input.to, 'format')}`)
  if (input.step !== undefined) {
    const { n, of } = input.step
    if (!Number.isInteger(n) || !Number.isInteger(of) || n < 1 || n > of || of > 2) throw new Error('report link: bad step')
    lines.push(`step: ${n} of ${of}`)
  }
  lines.push(`error: ${errorKind}`)
  for (const c of COMPONENTS) {
    const sha = input.pins[c]
    if (sha === undefined) continue
    if (!/^[0-9a-f]{7,40}$/.test(sha)) throw new Error('report link: a pin is not a commit')
    lines.push(`${c}: ${sha}`)
  }
  lines.push('', common.issueClosing)
  const q = new URLSearchParams({ title: common.issueTitle(page, errorKind), body: lines.join('\n') })
  const url = new URL(`https://github.com/OpenScaleDrawing/${repo}/issues/new`)
  url.search = q.toString()
  return url.href
}

/** What went wrong on the viewer. The viewer offers a link only for faults of its own code. */
export type ViewerCause =
  | 'renderer-fault' | 'renderer-throw' | 'missing-svg' | 'parsererror' | 'worker-crash'
  | 'file-problems' | 'refused' | 'check-guard' | 'timeout' | 'cancelled' | 'browser-limit'

const VIEWER_LINKED: ReadonlySet<ViewerCause> = new Set(['renderer-fault', 'renderer-throw', 'missing-svg', 'parsererror', 'worker-crash'])
export const viewerOffersLink = (cause: ViewerCause): boolean => VIEWER_LINKED.has(cause)

/** The converter page offers the link for every error, refusals included, except a browser limitation. */
export const converterOffersLink = (cause: 'error' | 'browser-limit'): boolean => cause !== 'browser-limit'
