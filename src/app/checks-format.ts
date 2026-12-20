// OFP's check results in plain terms. Schema errors come from Ajv, which runs
// without `verbose` exactly as OFP's own checks configure it; so a found value
// is looked up in the document by the error's path, and the expected values
// come from the error's params. Elements are named by their id where they
// have one, as OFP's other checks name them.

import { common } from './copy/common.ts'

export interface SchemaError {
  instancePath: string
  keyword: string
  params: Record<string, unknown>
  message?: string
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

const tokens = (pointer: string): string[] =>
  pointer === '' ? [] : pointer.slice(1).split('/').map(t => t.replace(/~1/g, '/').replace(/~0/g, '~'))

/** The value at a JSON pointer, if the document has one there. */
export function valueAt (doc: unknown, pointer: string): { found: boolean, value?: unknown } {
  let node: unknown = doc
  for (const t of tokens(pointer)) {
    if (Array.isArray(node) && /^\d+$/.test(t) && Number(t) < node.length) node = node[Number(t)]
    else if (isObject(node) && Object.hasOwn(node, t)) node = node[t]
    else return { found: false }
  }
  return { found: true, value: node }
}

/** Where an error is, in the checks' own terms: `walls/w1.end`, `metadata.name`, or "the file". */
export function where (doc: unknown, pointer: string): string {
  const t = tokens(pointer)
  if (t.length === 0) return common.checks.theFile
  let out = ''
  let node: unknown = doc
  for (let i = 0; i < t.length; i++) {
    const tok = t[i]
    if (Array.isArray(node) && /^\d+$/.test(tok)) {
      const el = node[Number(tok)]
      out += isObject(el) && typeof el.id === 'string' && el.id !== '' ? `/${el.id}` : `[${tok}]`
      node = el
    } else {
      out += out === '' ? tok : `.${tok}`
      node = isObject(node) ? node[tok] : undefined
    }
  }
  return out
}

const MAX_SHOWN = 60
/** A value as the page shows it: JSON, shortened. */
export function shown (v: unknown): string {
  let s: string
  try { s = JSON.stringify(v) ?? String(v) } catch { s = String(v) }
  return s.length > MAX_SHOWN ? `${s.slice(0, MAX_SHOWN - 1)}…` : s
}

export function formatSchemaError (doc: unknown, e: SchemaError): string {
  const at = where(doc, e.instancePath)
  const value = valueAt(doc, e.instancePath)
  const found = value.found ? shown(value.value) : '?'
  switch (e.keyword) {
    case 'required':
      return common.checks.missing(at, String(e.params.missingProperty))
    case 'additionalProperties':
    case 'unevaluatedProperties':
      return common.checks.notAllowed(at, String(e.params.additionalProperty ?? e.params.unevaluatedProperty))
    case 'const':
      if (e.instancePath === '/openfloorplan' && typeof e.params.allowedValue === 'string' && typeof value.value === 'string') {
        return common.checks.fileSaysVersion(value.value, e.params.allowedValue)
      }
      return common.checks.wrongValue(at, found, shown(e.params.allowedValue))
    case 'enum':
      return common.checks.oneOf(at, found, Array.isArray(e.params.allowedValues) ? e.params.allowedValues.map(shown) : [])
    case 'type':
      return common.checks.wrongType(at, String(e.params.type))
    default:
      return common.checks.other(at, e.message ?? e.keyword)
  }
}
