// OFP's own checks at the pinned version, run on every file. Each check runs
// on its own, guarded: OFP's checks after the schema assume a schema-valid
// shape and can throw on a malformed file, and a check that throws is
// reported as one that could not run, never as a problem of the file.

import { createChecks, referenceIssues, ringIssues, warnings as warningsOf } from 'ofp:checks'
import schema from 'ofp:schema' with { type: 'json' }
import { formatSchemaError } from '../checks-format.ts'
import { common } from '../copy/common.ts'

export interface Ran { schema: boolean, reference: boolean, ring: boolean, warnings: boolean }

export interface CheckResult {
  /** No problem, and every check ran. */
  valid: boolean
  /** Schema errors and reference and ring issues, in plain terms. */
  problems: string[]
  schemaErrors: number
  /** A line for each check that could not run. */
  info: string[]
  warnings: string[]
  /** Whether each check completed without throwing. */
  ran: Ran
}

let checks: ReturnType<typeof createChecks> | undefined
const instance = (): ReturnType<typeof createChecks> => (checks ??= createChecks(schema))

export function runChecks (doc: unknown): CheckResult {
  const problems: string[] = []
  const info: string[] = []
  const ran: Ran = { schema: false, reference: false, ring: false, warnings: false }
  let schemaErrors = 0
  try {
    const validate = instance().validate
    if (!validate(doc)) {
      for (const e of validate.errors ?? []) { problems.push(formatSchemaError(doc, e)); schemaErrors++ }
    }
    ran.schema = true
  } catch {
    info.push(common.checkCouldNotRun('schema'))
  }
  const issues = (name: 'reference' | 'ring', fn: (d: unknown) => { detail: string }[]): void => {
    try {
      const found = fn(doc).map(i => i.detail)
      problems.push(...found)
      ran[name] = true
    } catch {
      info.push(common.checkCouldNotRun(name))
    }
  }
  issues('reference', referenceIssues)
  issues('ring', ringIssues)
  let warnings: string[] = []
  try {
    warnings = warningsOf(doc)
    ran.warnings = true
  } catch {
    info.push(common.checkCouldNotRun('warnings'))
  }
  return { valid: problems.length === 0 && ran.schema && ran.reference && ran.ring, problems, schemaErrors, info, warnings, ran }
}
