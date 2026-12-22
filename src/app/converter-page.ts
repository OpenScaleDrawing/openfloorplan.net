// The converter page: the reducer's state applied to the page's static HTML,
// with the file's worker doing the work.

import { fileFormat } from '../data/file-formats.mjs'
import { common } from './copy/common.ts'
import { converter as copy } from './copy/converter.ts'
import type { Detection } from './detect.ts'
import type { CappedStep, ConvertResult } from './engine/pipeline.ts'
import { readRefusal } from './refusals.ts'
import { EventGate, converterEvent } from './events.ts'
import type { FileWorker, JobOutcome } from './job.ts'
import { admitFile } from './limits.ts'
import { outcomeOf } from './outcomes.ts'
import type { FormatKey } from './report/shape.ts'
import { browserLimit, probeSupport } from './support.ts'
import { canConvert, canPick, converterLive, converterStep, runningConverter, type ConverterAction, type ConverterState, type Link } from './ui/converter.ts'
import { $, clear, fileWorker, fillList, make, readPins, setLink, setLive, setText, shortPins, show, wireFileInput } from './ui/dom.ts'
import { groupedLine, stepOutline, stepSummary } from './ui/steps.ts'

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
    previewImage: $<HTMLImageElement>(root, 'preview-image'),
    previewOpen: $<HTMLAnchorElement>(root, 'preview-open'),
    rendererLine: $(root, 'renderer-line'),
    previewNote: $(root, 'preview-note'),
    to: $<HTMLSelectElement>(root, 'to'),
    convert: $<HTMLButtonElement>(root, 'convert'),
    cancel: $<HTMLButtonElement>(root, 'cancel'),
    error: $(root, 'error'),
    reason: $(root, 'reason'),
    dropError: $(root, 'drop-error'),
    failedStep: $(root, 'failed-step'),
    problems: $(root, 'problems'),
    converterReport: $(root, 'converter-report'),
    link: $<HTMLAnchorElement>(root, 'report-link'),
    result: $(root, 'result'),
    download: $<HTMLAnchorElement>(root, 'download'),
    total: $(root, 'total'),
    doneName: $(root, 'done-name'),
    previewErrors: $(root, 'preview-errors'),
    steps: $(root, 'steps'),
  }  // The drop box's own prompt, as built; it changes once a file is chosen.
  const staticDrop = el.dropPrompt.textContent ?? ''

  // The chosen file, drawn small before converting. Its own job: it sends no
  // event, and Convert, which cancels it, takes the file over.
  // It is an image, so nothing in it can run, and the link opens it full size.
  let previewUrl: string | undefined
  const unsetPreview = (): void => {
    el.previewImage.removeAttribute('src')
    show(el.previewImage, false)
    show(el.previewOpen, false)
    show(el.rendererLine, false)
    el.previewOpen.removeAttribute('href')
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    previewUrl = undefined
  }
  const clearPreview = (): void => { unsetPreview(); setText(el.previewNote, '') }
  function startPreview (w: FileWorker, f: File): void {
    unsetPreview()
    setText(el.previewNote, copy.previewDrawing)
    void w.run('preview', { name: f.name, pins }).then((o) => {
      if (worker !== w) return
      if (o.status === 'cancelled') { if (!el.previewImage.getAttribute('src')) clearPreview(); return }
      const svg = o.status === 'done' ? o.reply.svg : undefined
      if (typeof svg !== 'string') { setText(el.previewNote, copy.noPreview); return }
      el.previewImage.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      previewUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
      el.previewOpen.href = previewUrl
      show(el.previewImage, true)
      show(el.previewOpen, true)
      show(el.rendererLine, true)
      setText(el.previewNote, '')
    })
  }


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
    clear(el.problems)
    setText(el.converterReport, '')
  }

  function paint (): void {
    const s = state
    // The state, for the page's own styles and for its browser tests.
    root.dataset.state = s.name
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
    show(el.cancel, s.name === 'converting')
    // A file the page can't read is said in the drop box's own place; the
    // error box below is for a conversion that went wrong, and for the report
    // link of a refused read, when there is one.
    setText(el.dropError, s.name === 'refused-read' ? s.reason : '')
    show(el.dropError, s.name === 'refused-read')
    const err = (s.name === 'refused-read' && s.link !== null) || s.name === 'refused' || s.name === 'failed' || s.name === 'too-slow'
    show(el.error, err)
    if (s.name === 'refused-read') { setText(el.reason, ''); setLink(el.link, s.link, 'converter', short) }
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
  }

  wireFileInput(root, (f) => {
    worker?.dispose()
    clearResult()
    clearPreview()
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
      startPreview(w, f)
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
    setText(el.doneName, copy.readyName(r.name))
    setText(el.total, copy.total(r.total, r.atLeast))
    show(el.previewErrors, r.total > 0 || r.atLeast)
    fillSteps(r.steps)
    dispatch({ type: 'converted', output: r.name })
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
      // A best-effort read says so in the step's warnings.
      for (const w of s.warnings) sec.appendChild(make('p', w, { 'data-ref': 'step-warning' }))
      // Each kind folds on its own, with its count, and links to what it means.
      for (const k of stepOutline(s.groups)) {
        const kind = make('details', undefined, { 'data-kind': k.kind })
        const head = make('summary')
        head.appendChild(make('h4', copy.kindHeading(k.kind, k.groups.reduce((n, g) => n + g.entries.count, 0))))
        head.appendChild(document.createTextNode(' '))
        head.appendChild(make('a', copy.whatsThis, { href: `#key-${k.kind}`, 'data-key': k.kind }))
        kind.appendChild(head)
        for (const g of k.groups) {
          if (g.group !== undefined) kind.appendChild(make('h5', g.group))
          const ul = make('ul')
          fillList(ul, g.entries, (e) => groupedLine(e, g.group))
          kind.appendChild(ul)
        }
        sec.appendChild(kind)
      }
      const losses = root.querySelector<HTMLAnchorElement>(`[data-losses="${s.from}-${s.to}"]`)
      if (losses && s.incomplete) { const a = losses.cloneNode(true) as HTMLAnchorElement; a.hidden = false; sec.appendChild(a) }
      el.steps.appendChild(box)
    })
  }

  // A "what's this" link opens the key before the page moves to its term.
  root.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[data-key]')
    if (a) { const key = root.querySelector<HTMLDetailsElement>('.tool-key'); if (key) key.open = true }
  })

  dispatch({ type: 'init', supported: support.moduleWorkers })
}
