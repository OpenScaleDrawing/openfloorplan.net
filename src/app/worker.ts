// The file's worker. It holds the file's bytes for as long as the page keeps
// the file, and runs each job the page posts: detect, preview, convert, check,
// render, and Download SVG. Every reply carries its job's id.

import type { Detection } from './detect.ts'
import { checkFile, convertFile, detectFile, downloadSvg, renderPosted, type Pins } from './engine/pipeline.ts'
import type { FormatKey } from './report/shape.ts'

interface Job { type: string, jobId: number, [k: string]: unknown }

const scope = self as unknown as {
  postMessage (m: unknown, transfer?: Transferable[]): void
  addEventListener (type: 'message', fn: (e: MessageEvent) => void): void
}

let bytes: Uint8Array | undefined
let detection: Detection | undefined

const reply = (job: Job, status: 'done' | 'refused' | 'failed', body: Record<string, unknown> = {}, transfer: Transferable[] = []): void =>
  scope.postMessage({ ...body, jobId: job.jobId, status }, transfer)

/** What the page needs of a detection: never the file's text. */
export const detectionSummary = (d: Detection): Record<string, unknown> => {
  const out: Record<string, unknown> = { format: d.format }
  if ('container' in d) out.container = d.container
  if ('hint' in d) out.hint = d.hint
  if ('reason' in d) out.reason = d.reason
  return out
}

const detected = (): Detection => (detection ??= detectFile(bytes!))

/** The OFP to check or draw: the file's own, parsed once. */
const ofpSource = (): string | object => {
  const d = detected()
  return 'doc' in d ? d.doc : ('text' in d ? d.text : '')
}

async function run (job: Job): Promise<void> {
  switch (job.type) {
    case 'detect':
      return reply(job, 'done', { detection: detectionSummary(detected()) })
    case 'convert': {
      const r = await convertFile({
        bytes: bytes!, name: String(job.name), detection: detected(), to: job.to as FormatKey, pins: job.pins as Pins,
        onStep: (step) => scope.postMessage({ jobId: job.jobId, status: 'progress', step }),
      })
      if (r.status !== 'done') return reply(job, r.status, { result: r })
      const { ofpText, ...posted } = r
      return reply(job, 'done', { result: posted }, [r.bytes.buffer as ArrayBuffer])
    }
    case 'preview': {
      // The chosen file drawn before converting, so the visitor can see it is
      // the plan they meant: an OFP file as it is, any other as the OFP made
      // from it. Nothing is kept, and the drawing has no list.
      const d = detected()
      let source: string | object
      if (d.format === 'ofp') source = ofpSource()
      else {
        const r = await convertFile({ bytes: bytes!, name: String(job.name), detection: d, to: 'ofp', pins: job.pins as Pins, onStep: () => {} })
        if (r.status !== 'done') return reply(job, 'failed', {})
        source = r.ofpText
      }
      const { kind, svg } = renderPosted(source, null)
      return kind === 'drawn' && svg ? reply(job, 'done', { svg }) : reply(job, 'failed', {})
    }
    case 'check': {
      const r = checkFile(ofpSource())
      return 'refused' in r ? reply(job, 'refused', { reason: r.refused }) : reply(job, 'done', { check: r })
    }
    case 'render': {
      // The viewer's drawing: the file's default view.
      return reply(job, 'done', { render: renderPosted(ofpSource(), undefined) })
    }
    case 'svg-download': {
      const blob = downloadSvg(ofpSource())
      return blob ? reply(job, 'done', { blob }) : reply(job, 'failed', {})
    }
    default:
      return reply(job, 'failed', { reason: 'unknown job' })
  }
}

scope.addEventListener('message', (e: MessageEvent) => {
  const m = e.data as Job & { bytes?: ArrayBuffer }
  if (m.type === 'load') {
    bytes = new Uint8Array(m.bytes!)
    detection = undefined
    return
  }
  run(m).catch(() => reply(m, 'failed', { crashed: true }))
})
