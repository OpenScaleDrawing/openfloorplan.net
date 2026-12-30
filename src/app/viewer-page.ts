// The viewer: the reducer's state applied to the page's static HTML, with the
// file's worker checking and drawing.

import { fileFormat } from '../data/file-formats.mjs'
import { common } from './copy/common.ts'
import { viewer as copy } from './copy/viewer.ts'
import type { Detection } from './detect.ts'
import type { CheckPosted, RenderPosted } from './engine/pipeline.ts'
import { EventGate, viewerEvent } from './events.ts'
import type { FileWorker, JobOutcome } from './job.ts'
import { admitFile } from './limits.ts'
import { svgName } from './names.ts'
import { limitText } from './refusals.ts'
import { probeSupport } from './support.ts'
import { $, clear, clearDrawing, fileWorker, fillList, insertSvg, readPins, saveBlob, setLink, setLive, setText, shortPins, show, wireFileInput } from './ui/dom.ts'
import { fillRendererList, type PostedList } from './ui/renderer-list.ts'
import { downloadMessage, renderResultOf, viewerDetection, viewerLive, viewerLink, viewerStep, type RenderResult, type ViewerAction, type ViewerState } from './ui/viewer.ts'
import { nextScale, scrollFor, type ZoomAction } from './ui/zoom.ts'

const VERSION = '0.0.1'
const root = document.querySelector<HTMLElement>('[data-tool="viewer"]')
if (root) start(root)

function start (root: HTMLElement): void {
  const short = shortPins(readPins(root))
  const support = probeSupport()
  const gate = new EventGate()

  const el = {
    live: $(root, 'live'),
    unsupported: $(root, 'unsupported'),
    drop: $(root, 'drop'),
    dropFile: $(root, 'drop-file'),
    dropPrompt: $(root, 'drop-prompt'),
    cancel: $<HTMLButtonElement>(root, 'cancel'),
    reason: $(root, 'drop-error'),
    rendererLine: $(root, 'renderer-line'),
    converterLink: $(root, 'converter-link'),
    shown: $(root, 'shown'),
    verdict: $(root, 'verdict'),
    problems: $(root, 'problems'),
    info: $(root, 'info'),
    warnings: $(root, 'warnings'),
    warningsBox: $(root, 'warnings-box'),
    warningsSummary: $(root, 'warnings-summary'),
    drawing: $(root, 'drawing'),
    drawingNote: $(root, 'drawing-note'),
    link: $<HTMLAnchorElement>(root, 'report-link'),
    rendererList: $(root, 'renderer-list'),
    download: $<HTMLButtonElement>(root, 'download-svg'),
    downloadStatus: $(root, 'download-status'),
    downloadCancel: $<HTMLButtonElement>(root, 'download-cancel'),
    zoom: $(root, 'zoom'),
  }  // The drop box's own prompt, as built; it changes once a file is chosen.
  const staticDrop = el.dropPrompt.textContent ?? ''


  let state: ViewerState = { name: 'empty' }
  let worker: FileWorker | undefined
  let file: File | undefined
  let scale = 1

  const dispatch = (a: ViewerAction): void => {
    const before = state.name
    const t = viewerStep(state, a)
    state = t.state
    paint()
    if (before === 'checking' && state.name !== 'checking') el.live.focus()
    if (t.event && file) gate.once(file, viewerEvent(t.event))
  }

  function paint (): void {
    const s = state
    // The state, for the page's own styles and for its browser tests.
    root.dataset.state = s.name
    setLive(el.live, viewerLive(s, VERSION))
    show(el.unsupported, s.name === 'unsupported')
    show(el.drop, s.name !== 'unsupported')
    const chosen = 'file' in s ? common.chosenFile(s.file, s.name === 'other-format' ? s.format : undefined) : ''
    setText(el.dropFile, chosen)
    show(el.dropFile, chosen !== '')
    setText(el.dropPrompt, chosen ? el.dropPrompt.dataset.another ?? '' : staticDrop)
    const preparing = 'download' in s && s.download === 'preparing'
    show(el.cancel, s.name === 'checking')
    show(el.downloadCancel, preparing)
    show(el.zoom, s.name === 'shown-valid' || s.name === 'shown-invalid')
    show(el.reason, s.name === 'refused' || s.name === 'too-slow' || s.name === 'other-format')
    // Said only beside a drawing the renderer made.
    show(el.rendererLine, s.name === 'shown-valid' || s.name === 'shown-invalid')
    if (s.name === 'refused') setText(el.reason, s.reason)
    if (s.name === 'too-slow') setText(el.reason, copy.tooSlow)
    if (s.name === 'other-format') setText(el.reason, copy.otherFormat(s.format))
    show(el.converterLink, s.name === 'other-format')
    const verdict = 'verdict' in s ? s.verdict : undefined
    show(el.shown, verdict !== undefined)
    if (verdict) setText(el.verdict, verdict.valid ? copy.valid(VERSION) : copy.invalid(VERSION, verdict.problems))
    const drawn = s.name === 'shown-valid' || s.name === 'shown-invalid'
    setText(el.drawingNote, s.name === 'checking' && verdict ? common.drawing
      : s.name === 'verdict-only' ? common.tooComplexToDraw
        : s.name === 'too-large-to-show' ? common.tooLargeToShow
          : s.name === 'render-failed' ? (s.verdict ? common.rendererBug : common.viewerBug) : '')
    if (!drawn) clearDrawing(el.drawing)
    setLink(el.link, s.name === 'render-failed' ? viewerLink(s) : null, 'viewer', short)
    const dl = 'download' in s ? s.download : undefined
    show(el.download, dl !== undefined)
    if (dl !== undefined) el.download.disabled = dl === 'preparing'
    // The download's own message is announced by the page's one live region.
    setText(el.downloadStatus, dl !== undefined ? downloadMessage(dl) : '')
  }

  const clearAll = (): void => {
    for (const e of [el.problems, el.info, el.warnings, el.rendererList]) clear(e)
    show(el.warningsBox, false)
    clearDrawing(el.drawing)
    scale = 1
  }

  wireFileInput(root, (f) => {
    worker?.dispose()
    clearAll()
    file = f
    dispatch({ type: 'file', name: f.name })
    const size = admitFile(f)
    if (size) { dispatch({ type: 'refuse', reason: limitText(size) }); return }
    const w = fileWorker(root, f)
    worker = w
    void w.run('detect').then(async (o) => {
      if (worker !== w) return
      if (o.status !== 'done') { dispatch({ type: 'refuse', reason: common.unreadable }); return }
      const d = o.reply.detection as Detection
      const action = viewerDetection(d, { simpledraw: fileFormat('simpledraw').name, gridsnap: fileFormat('gridsnap').name, opencalque: fileFormat('opencalque').name, sweethome3d: fileFormat('sweethome3d').name })
      if (action.type !== 'check') { dispatch(action); return }
      dispatch({ type: 'check' })
      const c = await w.run('check')
      if (worker !== w) return
      if (!onChecked(c)) return
      const r = await w.run('render', { source: 'file' })
      if (worker === w) onRendered(r)
    })
  })

  function onChecked (o: JobOutcome): boolean {
    if (o.status === 'timeout') { dispatch({ type: 'check-timeout' }); return false }
    if (o.status === 'cancelled') return false
    if (o.status === 'crashed' || o.status === 'unreadable' || o.status === 'failed') { dispatch({ type: 'crash' }); return false }
    if (o.status === 'refused') { dispatch({ type: 'refuse', reason: String(o.reply.reason) }); return false }
    if (!('reply' in o)) return false
    const c = o.reply.check as CheckPosted
    fillList(el.problems, c.problems, (p) => p)
    fillList(el.info, { count: c.info.length, first: c.info }, (p) => p)
    fillList(el.warnings, c.warnings, (p) => p)
    // Warnings never change the verdict: one line, which opens to the list.
    setText(el.warningsSummary, copy.warnings(c.warnings.count))
    show(el.warningsBox, c.warnings.count > 0)
    dispatch({ type: 'verdict', verdict: { valid: c.valid, problems: c.problemCount } })
    return true
  }

  function onRendered (o: JobOutcome): void {
    const result = ((): RenderResult => {
      if (o.status === 'timeout') return 'timeout'
      if (o.status === 'cancelled') return 'cancelled'
      if (o.status !== 'done') return 'throw'
      const r = o.reply.render as RenderPosted
      if (r.list) fillRendererList(el.rendererList, r.list as PostedList, 'viewer', short)
      const result = renderResultOf(r)
      if (result === 'drawn' || result === 'faults') {
        if (!r.svg || !insertSvg(el.drawing, r.svg, common.drawingLabel)) return 'parsererror'
        fit()
      }
      return result
    })()
    if (o.status === 'crashed') { dispatch({ type: 'crash' }); return }
    dispatch({ type: 'render', result })
  }

  el.cancel.addEventListener('click', () => {
    worker?.cancel()
    dispatch({ type: 'cancel' })
    el.live.focus()
  })

  // Download SVG's own Cancel, beside it; focus stays with the download.
  el.downloadCancel.addEventListener('click', () => {
    worker?.cancel()
    dispatch({ type: 'download-failed', why: 'cancelled' })
    el.download.focus({ preventScroll: true })
  })

  el.download.addEventListener('click', () => {
    if (!worker || !file) return
    const name = svgName(file.name)
    dispatch({ type: 'download-start' })
    el.downloadCancel.focus({ preventScroll: true })
    void worker.run('svg-download').then((o) => {
      if (o.status === 'done' && o.reply.blob instanceof Blob) {
        saveBlob(o.reply.blob, name)
        dispatch({ type: 'download-done' })
      } else {
        dispatch({ type: 'download-failed', why: o.status === 'unreadable' ? 'unreadable' : o.status === 'timeout' ? 'timeout' : 'cancelled' })
      }
      el.download.focus({ preventScroll: true })
    })
  })

  const svg = (): SVGSVGElement | null => el.drawing.querySelector('svg')
  function fit (): void {
    scale = 1
    const s = svg()
    if (s) { s.style.width = '100%'; s.style.height = 'auto' }
  }
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-zoom]')) {
    b.addEventListener('click', () => {
      const s = svg()
      if (!s) return
      const action = b.dataset.zoom as ZoomAction
      const next = nextScale(scale, action)
      if (action === 'fit') { fit(); return }
      const box = el.drawing
      const view = { scrollLeft: box.scrollLeft, scrollTop: box.scrollTop, clientWidth: box.clientWidth, clientHeight: box.clientHeight }
      s.style.width = `${box.clientWidth * next}px`
      const pos = scrollFor(view, scale, next)
      box.scrollLeft = pos.scrollLeft
      box.scrollTop = pos.scrollTop
      scale = next
    })
  }

  dispatch({ type: 'init', supported: support.moduleWorkers })
}
