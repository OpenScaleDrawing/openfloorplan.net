// The browser floor. Both pages need module workers. The converter also needs
// DecompressionStream('deflate-raw') to read a zipped .sh3d; without it, only
// such a zip is refused. Neither limitation is a converter defect, so neither
// message offers a report link.

import type { Detection } from './detect.ts'

type WorkerCtor = new (url: string, options?: { type?: string }) => { terminate?: () => void }
type DecompressionCtor = new (format: string) => unknown

/**
 * Whether the Worker constructor understands `type: 'module'`. The options are
 * read before the URL is resolved, so an engine that knows `type` reads the
 * getter; the URL cannot be parsed, so the call then throws, with no fetch and
 * no policy check. An engine that does not know `type` never reads it.
 */
export function moduleWorkers (WorkerImpl: WorkerCtor | null | undefined = (globalThis as { Worker?: WorkerCtor }).Worker): boolean {
  if (typeof WorkerImpl !== 'function') return false
  let ok = false
  try {
    new WorkerImpl(PROBE_URL, { get type () { ok = true; return 'module' } })?.terminate?.()
  } catch {}
  return ok
}

/** A URL no engine can parse. */
export const PROBE_URL = 'http://['

/** Pass null for an engine without it. */
export function deflateRaw (Impl: DecompressionCtor | null | undefined = (globalThis as { DecompressionStream?: DecompressionCtor }).DecompressionStream): boolean {
  if (typeof Impl !== 'function') return false
  try {
    new Impl('deflate-raw')
    return true
  } catch {
    return false
  }
}

export interface Support {
  moduleWorkers: boolean
  deflateRaw: boolean
}

export const probeSupport = (): Support => ({ moduleWorkers: moduleWorkers(), deflateRaw: deflateRaw() })

/** Whether the page can run at all. */
export const pageSupported = (s: Support): boolean => s.moduleWorkers

/** The browser limitation that stops the converter reading this file, if any. */
export function browserLimit (page: 'converter' | 'viewer', detection: Detection, s: Support): 'no-deflate-raw' | undefined {
  if (page !== 'converter') return undefined
  return detection.format === 'sweethome3d' && detection.container === 'zip' && !s.deflateRaw ? 'no-deflate-raw' : undefined
}
