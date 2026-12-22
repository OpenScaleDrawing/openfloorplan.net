// The converter page: the reducer's state applied to the page's static HTML,
// with the file's worker doing the work.

import { fileFormat } from '../data/file-formats.mjs'
import { common } from './copy/common.ts'
import { converter as copy } from './copy/converter.ts'
import type { Detection } from './detect.ts'
import type { CappedStep, ConvertResult, RenderPosted } from './engine/pipeline.ts'
import { readRefusal } from './refusals.ts'
import { EventGate, converterEvent } from './events.ts'
import type { FileWorker, JobOutcome } from './job.ts'
import { admitFile } from './limits.ts'
import { outcomeOf } from './outcomes.ts'
import type { FormatKey } from './report/shape.ts'
import { browserLimit, probeSupport } from './support.ts'
import { canConvert, canPick, converterLive, converterStep, runningConverter, type ConverterAction, type ConverterState, type Link } from './ui/converter.ts'
import { $, clear, clearDrawing, fileWorker, fillList, insertSvg, make, readPins, setLink, setLive, setText, shortPins, show, wireFileInput } from './ui/dom.ts'
import { groupedLine, stepOutline, stepSummary } from './ui/steps.ts'
import { fillRendererList, type PostedList } from './ui/renderer-list.ts'

const root = document.querySelector<HTMLElement>('[data-tool="converter"]')
if (root) start(root)

function start (root: HTMLElement): void {
  const pins = readPins(root)
  const short = shortPins(pins)
  const support = probeSupport()
  const gate = new EventGate()
  const formatName = (k: FormatKey): string => fileFormat(k).name

  const el = {
    live: $(root, 'live'),
    unsupported: $(root, 'unsupported'),
    drop: $(root, 'drop'),
    dropFile: $(root, 'drop-file'),
    dropPrompt: $(root, 'drop-prompt'),
    to: $<HTMLSelectElement>(root, 'to'),
    convert: $<HTMLButtonElement>(root, 'convert'),
    cancel: $<HTMLButtonElement>(root, 'cancel'),
    error: $(root, 'error'),
    reason: $(root, 'reason'),
    failedStep: $(root, 'failed-step'),
    problems: $(root, 'problems'),
    converterReport: $(root, 'converter-report'),
    link: $<HTMLAnchorElement>(root, 'report-link'),
    result: $(root, 'result'),
    download: $<HTMLAnchorElement>(root, 'download'),
    total: $(root, 'total'),
    steps: $(root, 'steps'),
    drawing: $(root, 'drawing'),
    drawingNote: $(root, 'drawing-note'),
    drawingLink: $<HTMLAnchorElement>(root, 'drawing-link'),
    rendererList: $(root, 'renderer-list'),
  }  // The drop box's own prompt, as built; it changes once a file is chosen.
  const staticDrop = el.dropPrompt.textContent ?? ''


  let state: ConverterState = { name: 'empty' }
  let worker: FileWorker | undefined
  let file: File | undefined
  let run: object = {}
  let blobUrl: string | undefined
  let failure: { step?: number, of: number } | undefined

  const dispatch = (a: ConverterAction): void => {
    const before = state.name
    const t = converterStep(state, a)
    state = t.state
    paint()
    // Keep keyboard focus somewhere meaningful as Convert and Cancel come and go.
    const now: ConverterState['name'] = state.name
    if (before !== 'converting' && now === 'converting') el.cancel.focus()
    else if (before === 'converting' && now !== 'converting') el.live.focus()
    if (t.event && (state.name === 'done' || state.name === 'refused' || state.name === 'failed' || state.name === 'too-slow')) {
      gate.once(run, converterEvent(state.from, state.to, t.event))
    }
  }

  const clearResult = (): void => {
    if (blobUrl) URL.revokeObjectURL(blobUrl)
    blobUrl = undefined
    clear(el.steps)
    clearDrawing(el.drawing)
    clear(el.rendererList)
    clear(el.problems)
    setText(el.converterReport, '')
  }

  function paint (): void {
    const s = state
    // The state, for the page's own styles and for its browser tests.
    root.dataset.state = s.name
    root.dataset.drawing = s.name === 'done' ? s.drawing.state : ''
    setLive(el.live, converterLive(s, formatName))
    show(el.unsupported, s.name === 'unsupported')
    show(el.drop, s.name !== 'unsupported')
    const chosen = 'file' in s && s.file !== undefined ? common.chosenFile(s.file, 'from' in s ? formatName(s.from) : undefined) : ''
    setText(el.dropFile, chosen)
    show(el.dropFile, chosen !== '')
    setText(el.dropPrompt, chosen ? el.dropPrompt.dataset.another ?? '' : staticDrop)
    // The reducer's own rules: Convert stays off in done until "to" changes.
    const pickable = canPick(s)
    el.to.disabled = !pickable
    if (pickable && 'from' in s) for (const o of el.to.options) o.disabled = o.value === '' || o.value === s.from
    // The state is the only source of the picker's value, so a new file never
    // leaves an old target showing (re-choosing it would fire no change).
    el.to.value = 'to' in s && s.to !== undefined ? s.to : ''
    el.convert.disabled = !canConvert(s)
    show(el.cancel, s.name === 'converting' || (s.name === 'done' && s.drawing.state === 'drawing'))
    const err = s.name === 'refused-read' || s.name === 'refused' || s.name === 'failed' || s.name === 'too-slow'
    show(el.error, err)
    if (s.name === 'refused-read') { setText(el.reason, s.reason); setLink(el.link, s.link, 'converter', short) }
    let failedAt = ''
    if ((s.name === 'refused' || s.name === 'failed') && s.step !== undefined && failure) {
      const at = s.step
      failedAt = copy.failedAt(at, failure.of, formatName(at === 1 ? s.from : 'ofp'), formatName(at === 1 && failure.of === 2 ? 'ofp' : s.to))
    }
    setText(el.failedStep, failedAt)
    if (s.name === 'refused' || s.name === 'failed') {
      setText(el.reason, s.reason)
      setLink(el.link, s.link, 'converter', short, { from: s.from, to: s.to, ...(failure?.step ? { step: { n: failure.step, of: failure.of } } : {}) })
    }
    if (s.name === 'too-slow') { setText(el.reason, copy.tooSlow); setLink(el.link, s.link, 'converter', short, { from: s.from, to: s.to }) }
    show(el.result, s.name === 'done')
    if (s.name === 'done') {
      const d = s.drawing
      setText(el.drawingNote, d.state === 'drawing' ? common.drawing : d.state === 'too-large' ? common.tooLargeToShow : d.state === 'too-complex' ? common.tooComplexToDraw : d.state === 'bug' ? common.rendererBug : '')
      if (d.state === 'bug') setLink(el.drawingLink, d.link, 'converter', short, { from: s.from, to: s.to })
      else setLink(el.drawingLink, null, 'converter', short)
      if (d.state === 'too-complex' || d.state === 'too-large' || d.state === 'bug') clearDrawing(el.drawing)
    }
  }

  wireFileInput(root, (f) => {
    worker?.dispose()
    clearResult()
    run = {}
    file = f
    dispatch({ type: 'file', name: f.name })
    const size = admitFile(f)
    if (size) {
      dispatch({ type: 'refuse-read', reason: common.tooLargeBytes(size.value, size.max), link: outcomeOf({ source: 'page', reason: 'limit' }).link })
      return
    }
    const w = fileWorker(root, f)
    worker = w
    void w.run('detect').then((o) => {
      if (worker !== w) return
      if (o.status === 'unreadable' || o.status !== 'done') {
        dispatch({ type: 'refuse-read', reason: common.unreadable, link: outcomeOf({ source: 'page', reason: 'unreadable' }).link })
        return
      }
      const d = o.reply.detection as Detection
      const refusal = readRefusal(d)
      if (refusal) { dispatch({ type: 'refuse-read', reason: refusal.reason, link: outcomeOf(refusal.failure).link }); return }
      if (browserLimit('converter', d, support)) { dispatch({ type: 'refuse-read', reason: common.noDeflateRaw, link: null }); return }
      dispatch({ type: 'detected', from: d.format as FormatKey })
    })
  })

  el.to.addEventListener('change', () => {
    clearResult()
    dispatch({ type: 'pick', to: el.to.value as FormatKey })
  })

  el.cancel.addEventListener('click', () => {
    worker?.cancel()
    dispatch({ type: 'cancel' })
  })

  el.convert.addEventListener('click', () => {
    if (!worker || !file || !canConvert(state) || !('to' in state) || state.to === undefined) return
    const { from, to } = state
    const w = worker
    const steps = from === 'ofp' || to === 'ofp' ? 1 : 2
    clearResult()
    run = {}
    failure = undefined
    dispatch({ type: 'convert', steps })
    void w.run('convert', { to, name: file.name, pins }, [], (n) => dispatch({ type: 'step', n }))
      .then((o) => onConverted(w, o, steps))
  })

  function onConverted (w: FileWorker, o: JobOutcome, steps: number): void {
    if (worker !== w || state.name !== 'converting') return
    const converter = runningConverter(state)
    if (o.status === 'cancelled') return
    if (o.status === 'timeout') { dispatch({ type: 'timeout', link: outcomeOf({ source: 'timeout', converter }).link }); return }
    if (o.status === 'crashed' || o.status === 'unreadable') {
      const f = o.status === 'crashed' ? { source: 'converter-throw' as const, converter } : { source: 'page' as const, reason: 'unreadable' as const }
      dispatch({ type: 'convert-failed', outcome: outcomeOf(f).outcome, reason: o.status === 'crashed' ? copy.converterBug : copy.reread, link: outcomeOf(f).link })
      return
    }
    if (!('reply' in o)) return
    const r = o.reply.result as ConvertResult
    if (r.status !== 'done') {
      failure = { ...(r.step !== undefined ? { step: r.step } : {}), of: steps }
      if (r.problems) fillList(el.problems, r.problems, (p) => p)
      if (r.report) setText(el.converterReport, r.report)
      dispatch({ type: 'convert-failed', outcome: r.status, reason: r.reason, link: r.outcome.link as Link, ...(r.step !== undefined ? { step: r.step } : {}) })
      return
    }
    const blob = new Blob([r.bytes as BlobPart], { type: r.mime })
    blobUrl = URL.createObjectURL(blob)
    el.download.href = blobUrl
    el.download.download = r.name
    setText(el.total, copy.total(r.total, r.atLeast))
    fillSteps(r.steps)
    dispatch({ type: 'converted', output: r.name })
    void w.run('render', { source: 'converted' }).then((ro) => onRendered(w, ro))
  }

  function onRendered (w: FileWorker, o: JobOutcome): void {
    if (worker !== w || state.name !== 'done' || state.drawing.state !== 'drawing') return
    const bug: Link = { repo: 'ofp-converters', errorKind: 'renderer-fault' }
    if (o.status === 'timeout' || o.status === 'cancelled') { dispatch({ type: 'render', result: 'too-complex' }); return }
    if (o.status !== 'done') { dispatch({ type: 'render-bug', link: bug }); return }
    const r = o.reply.render as RenderPosted
    if (r.list) fillRendererList(el.rendererList, r.list as PostedList, 'converter', short)
    if (r.kind === 'too-large') { dispatch({ type: 'render', result: 'too-large' }); return }
    if (r.kind !== 'drawn' || !r.svg || !insertSvg(el.drawing, r.svg, common.drawingLabel)) { dispatch({ type: 'render-bug', link: bug }); return }
    dispatch({ type: 'render', result: r.list && r.list.faults.count > 0 ? 'faults' : 'shown' })
  }

  function fillSteps (steps: CappedStep[]): void {
    clear(el.steps)
    steps.forEach((s, i) => {
      // One line per step, which opens to the detail.
      const box = make('details', undefined, { 'data-step': String(i + 1) })
      const summary = make('summary')
      summary.appendChild(make('strong', copy.stepTitle(i + 1, steps.length, formatName(s.from), formatName(s.to))))
      summary.appendChild(document.createTextNode(': '))
      summary.appendChild(make('span', stepSummary(s), { 'data-ref': 'step-count' }))
      box.appendChild(summary)
      const sec = make('section')
      box.appendChild(sec)
      // Why the step may be incomplete: the converter does not list everything, or a best-effort read.
      if (s.incompleteReason === 'converter-incomplete') sec.appendChild(make('p', copy.notComplete, { 'data-ref': 'step-incomplete' }))
      for (const w of s.warnings) sec.appendChild(make('p', w, { 'data-ref': 'step-warning' }))
      for (const k of stepOutline(s.groups)) {
        sec.appendChild(make('h4', copy.kind[k.kind], { 'data-kind': k.kind }))
        for (const g of k.groups) {
          if (g.group !== undefined) sec.appendChild(make('h5', g.group))
          const ul = make('ul')
          fillList(ul, g.entries, (e) => groupedLine(e, g.group))
          sec.appendChild(ul)
        }
      }
      const losses = root.querySelector<HTMLAnchorElement>(`[data-losses="${s.from}-${s.to}"]`)
      if (losses && s.incomplete) { const a = losses.cloneNode(true) as HTMLAnchorElement; a.hidden = false; sec.appendChild(a) }
      el.steps.appendChild(box)
    })
  }

  dispatch({ type: 'init', supported: support.moduleWorkers })
}
