// The pinned converter sources, as the app imports them. scripts/build-app.mjs
// resolves each `ofp:` specifier to the staged source of its component
// (converters.json); these declarations give the app's type check the parts it
// uses. They describe the pinned code, and change only with a pin move.

declare module 'ofp:checks' {
  export interface ChecksInstance {
    validate: ((doc: unknown) => boolean) & { errors?: { instancePath: string, keyword: string, params: Record<string, unknown>, message?: string }[] | null }
  }
  export function createChecks (schema: object): ChecksInstance
  export const ELEMENT_LISTS: readonly string[]
  export function referenceIssues (doc: unknown): { issue: string, detail: string }[]
  export function ringIssues (doc: unknown): { issue: string, detail: string }[]
  export function warnings (doc: unknown): string[]
}

declare module 'ofp:schema' {
  const schema: { $id: string } & Record<string, unknown>
  export default schema
}

declare module 'ofp:renderer' {
  export interface ReportEntry { row: string, id?: string, at?: string, message: string }
  export interface Report {
    version: string | null
    rejected?: ReportEntry
    [array: string]: ReportEntry[] | ReportEntry | string | null | undefined
  }
  export interface RenderOptions {
    view?: string | null
    idPrefix?: string
    hairline?: 'non-scaling' | 'fixed'
  }
  export interface RenderResult { svg?: string, report: Report, views: string[], levels: string[] }
  export function render (input: string | Uint8Array | object, options?: RenderOptions): RenderResult
}

declare module 'ofp:renderer/report.ts' {
  export function emptyReport (version: string | null): Record<string, unknown>
}

declare module 'ofp:simpledraw' {
  export interface ReportSection { title: string, lines: { text: string, ids?: string[] }[], keys?: string[], fileLevel?: boolean[] }
  export interface Report { direction: 'export' | 'import', input: string, output: string, opening: string[], sections: ReportSection[] }
  export class ConversionRefused extends Error {
    readonly report: Report
    readonly kind: string
    readonly cause?: string
  }
  export interface ConvertOptions { sourceName?: string, outputName?: string }
  export const simpledraw: {
    toOfp (input: string | object, options?: ConvertOptions): { ofp: Record<string, unknown>, bytes: Uint8Array, report: Report, reportText: string, checkedSha256: string }
    fromOfp (input: string | Uint8Array, options?: ConvertOptions):
    { ok: true, simpledraw: Record<string, unknown>, text: string, report: Report, reportText: string } |
    { ok: false, kind: string, reason: string, report: Report, reportText: string }
  }
}

declare module 'ofp:simpledraw/simpledraw/report/format.ts' {
  export const EXPORT_SECTIONS: readonly [string, string]
  export const IMPORT_SECTIONS: readonly [string, string, string]
}

declare module 'ofp:simpledraw/simpledraw/report/kinds-export.ts' {
  export const HEADER_ID: string
}

declare module 'ofp:gridsnap/convert.mjs' {
  export class Refused extends Error {}
  export interface ConvertOptions { ringIssues?: (doc: unknown) => { issue: string, detail: string }[] }
  export function gridsnapToOfp (doc: unknown, options?: ConvertOptions): { ofp: Record<string, unknown>, entries: unknown, complete: boolean, warnings: unknown }
  export function ofpToGridsnap (ofp: unknown): { gridsnap: Record<string, unknown>, entries: unknown, complete: boolean, warnings: unknown }
  export function serialise (doc: unknown): string
}

declare module 'ofp:opencalque/to-ofp.mjs' {
  export class Refused extends Error {}
  export function toOfp (doc: unknown, options?: { bestEffort?: boolean }): { ofp: Record<string, unknown>, losses: string[], entries: unknown, complete: boolean, warnings: unknown }
  export function serialiseOfp (ofp: unknown): string
}

declare module 'ofp:opencalque/to-opencalque.mjs' {
  export class Refused extends Error {}
  export function toOpenCalque (ofp: unknown): Record<string, unknown> & { entries: unknown, complete: boolean, warnings: unknown }
  export function assemble (lists: unknown, docId: string): Record<string, unknown>
  export function docIdFromHash (hex: string): string
  export function serialiseOpenCalque (doc: unknown): string
}

declare module 'ofp:sweethome3d/read-sh3d.mjs' {
  export class NotSh3d extends Error {}
  export class OldSh3d extends Error {}
  export class Damaged extends Error {}
  export class TooLarge extends Error { limit: number }
  export function listZip (bytes: Uint8Array): { name: Uint8Array, dir: boolean }[]
  export function readSh3d (bytes: Uint8Array, options?: { maxHomeBytes?: number }): Promise<{ xml: string, embedded: number }>
  export function embeddedEntry (n: number): Record<string, unknown> | null
}

declare module 'ofp:sweethome3d/sh3d-to-ofp.mjs' {
  export function convert (xml: string): { ofp: Record<string, unknown>, notes: string[], entries: unknown, complete: boolean, warnings: unknown }
  export function serialiseOfp (ofp: unknown): string
}

declare module 'ofp:sweethome3d/ofp-to-sh3d.mjs' {
  export function convert (doc: unknown): { xml: string, notes: string[], entries: unknown, complete: boolean, warnings: unknown }
}
