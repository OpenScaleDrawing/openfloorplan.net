// One module worker per file. The worker lives as long as its file and holds
// its bytes; the page keeps only the File, so that after the worker is
// terminated it can read the file again into a fresh one. Detection,
// conversion, drawing and Download SVG are jobs on that worker. Each job has
// its own id and timer and settles once; settling does not end the worker.
// Cancel, a timeout, a worker error or an unreadable message terminate it.
// Any message whose job id or worker is not the current one is dropped.

import { TIME_LIMIT_MS } from './limits.ts'

export interface WorkerLike {
  postMessage (message: unknown, transfer?: Transferable[]): void
  terminate (): void
  addEventListener (type: 'message' | 'error' | 'messageerror', listener: (e: { data?: unknown }) => void): void
  removeEventListener (type: 'message' | 'error' | 'messageerror', listener: (e: { data?: unknown }) => void): void
}

/** What the worker posts for a job. */
export interface JobReply {
  jobId: number
  status: 'done' | 'refused' | 'failed'
  [k: string]: unknown
}

export type JobOutcome =
  | { status: 'done' | 'refused' | 'failed', reply: JobReply }
  | { status: 'timeout' | 'cancelled' | 'crashed' }
  /** The kept file could not be read again for a fresh worker. */
  | { status: 'unreadable' }

export interface Timers {
  setTimeout (fn: () => void, ms: number): unknown
  clearTimeout (handle: unknown): void
}

const realTimers: Timers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: h => clearTimeout(h as ReturnType<typeof setTimeout>),
}

interface Pending {
  id: number
  settle (o: JobOutcome): void
}

export class FileWorker {
  private worker: WorkerLike | undefined
  private pending: Pending | undefined
  private nextId = 1

  constructor (
    private readonly makeWorker: () => WorkerLike,
    /** Reads the kept File again. Rejects if it can no longer be read. */
    private readonly readFile: () => Promise<ArrayBuffer>,
    private readonly timers: Timers = realTimers,
    private readonly timeLimit = TIME_LIMIT_MS,
  ) {}

  /** Whether a worker is alive for this file. */
  get alive (): boolean { return this.worker !== undefined }

  /** Whether a job is running. */
  get busy (): boolean { return this.pending !== undefined }

  /**
   * Runs a job. A job already running is cancelled first, and its worker
   * terminated, so that no job's timer counts another job's time.
   */
  async run (type: string, payload: Record<string, unknown> = {}, transfer: Transferable[] = [], onProgress?: (step: number) => void): Promise<JobOutcome> {
    if (this.pending) this.cancel()
    const id = this.nextId++
    let worker = this.worker
    if (!worker) {
      // Cancel, or another job, may come while the file is read.
      let cancelled = false
      this.pending = { id, settle: () => { cancelled = true } }
      let bytes: ArrayBuffer
      try {
        bytes = await this.readFile()
      } catch {
        if (this.pending?.id === id) this.pending = undefined
        return cancelled ? { status: 'cancelled' } : { status: 'unreadable' }
      }
      if (cancelled || this.pending?.id !== id) return { status: 'cancelled' }
      worker = this.makeWorker()
      this.worker = worker
      worker.postMessage({ type: 'load', bytes }, [bytes])
    }
    const w = worker
    return await new Promise<JobOutcome>(resolve => {
      let done = false
      const onMessage = (e: { data?: unknown }): void => {
        const d = e.data as Partial<JobReply> | undefined
        if (this.worker !== w || !d || d.jobId !== id) return
        if ((d as { status?: string }).status === 'progress') { if (!done) onProgress?.(Number((d as { step?: unknown }).step)); return }
        if (d.status !== 'done' && d.status !== 'refused' && d.status !== 'failed') return
        settle({ status: d.status, reply: d as JobReply })
      }
      const onError = (): void => { if (this.worker === w) { this.end(); settle({ status: 'crashed' }) } }
      const timer = this.timers.setTimeout(() => { this.end(); settle({ status: 'timeout' }) }, this.timeLimit)
      const settle = (o: JobOutcome): void => {
        if (done) return
        done = true
        this.timers.clearTimeout(timer)
        w.removeEventListener('message', onMessage)
        w.removeEventListener('error', onError)
        w.removeEventListener('messageerror', onError)
        if (this.pending?.id === id) this.pending = undefined
        resolve(o)
      }
      this.pending = { id, settle }
      w.addEventListener('message', onMessage)
      w.addEventListener('error', onError)
      w.addEventListener('messageerror', onError)
      w.postMessage({ ...payload, type, jobId: id }, transfer)
    })
  }

  /** Cancels the running job, if any, and terminates the worker. */
  cancel (): void {
    const p = this.pending
    this.pending = undefined
    this.end()
    p?.settle({ status: 'cancelled' })
  }

  /** Ends the file's worker: a new file, or the page leaving. */
  dispose (): void {
    this.cancel()
  }

  private end (): void {
    this.worker?.terminate()
    this.worker = undefined
  }
}
