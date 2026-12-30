// Words the two tool pages share and set at run time. Every visitor-facing
// string the app writes comes from copy/; a production build fails on any
// placeholder (a word in double square brackets) left in a published page's copy.

import { fileFormats } from '../../data/file-formats.mjs'

const num = (n: number): string => n.toLocaleString('en-US')
const mb = (bytes: number): string => (bytes / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 1 })
/** "a" or "an" before a format's name, by its first letter. */
export const aFormat = (name: string): string => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`
const plural = (n: number, one: string, many: string): string => `${num(n)} ${n === 1 ? one : many}`

/** The JSON Schema type names, as a reader says them. */
const TYPES: Record<string, string> = {
  number: 'a number',
  integer: 'a whole number',
  string: 'text',
  boolean: 'true or false',
  object: 'an object',
  array: 'a list',
  null: 'empty (null)',
}

const CHECKS: Record<'schema' | 'reference' | 'ring' | 'warnings', string> = {
  schema: 'The check of the file\'s structure could not run, so the file is not counted as valid.',
  reference: 'The check that every reference points to an element could not run, so the file is not counted as valid.',
  ring: 'The check of the file\'s outlines could not run, so the file is not counted as valid.',
  warnings: 'The check for warnings could not run.',
}

const names = fileFormats.map((f) => f.name)
const NONE_OF_THE_FORMATS = `This page reads ${names.slice(0, -1).join(', ')} and ${names.at(-1)} files, and doesn't recognize this one as any of them.`

export const common = {
  reading: (name: string) => `Reading ${name}…`,
  readAs: (format: string) => `Read as ${aFormat(format)} file.`,
  // The chosen file, in the drop box: its name, then its format once read.
  chosenFile: (name: string, format?: string) => (format ? `${name}: ${aFormat(format)} file` : name),
  browserTooOld: 'This browser can\'t run the converter. Try an up-to-date browser.',
  noDeflateRaw: 'This browser can\'t open zipped Sweet Home 3D files. Try an up-to-date browser.',
  notOfp: 'This is not an Open Floor Plan file.',
  noneOfTheFormats: NONE_OF_THE_FORMATS,
  notJson: NONE_OF_THE_FORMATS,
  unreadableZip: 'This zipped file could not be opened. It may be damaged.',
  oldSweetHome3d: 'This Sweet Home 3D file was saved by an older Sweet Home 3D, which this page can\'t read. Open it in an up-to-date Sweet Home 3D, save it, and try again.',
  gridsnapBundle: 'This looks like a Gridsnap project saved with its own images, which this page can\'t read yet. It reads Gridsnap projects saved as .gridsnap.json.',
  ofpPackage: 'This is an Open Floor Plan package. This page reads single .ofp.json files.',
  unreadable: 'The file could not be read. Try choosing it again.',
  hintVersionNotText: 'This looks like an Open Floor Plan file, but its format version is not written as text (for example "0.0.1"), so it can\'t be read.',
  hintNoVersion: 'This looks like an Open Floor Plan file, but it does not say which version of the format it uses, so it can\'t be read.',
  tooLargeBytes: (bytes: number, max: number) => `This file is ${mb(bytes)} MB. This page reads files up to ${mb(max)} MB.`,
  homeXmlTooLarge: (max: number) => `The plan inside this Sweet Home 3D file is more than ${mb(max)} MB unpacked. This page reads up to ${mb(max)} MB.`,
  tooManyElements: (n: number, max: number) => `This plan has ${num(n)} elements. This page reads up to ${num(max)}.`,
  editorTooManyElements: (editor: string, n: number, max: number) => `This plan has ${num(n)} elements. ${editor} files on this page hold up to ${num(max)}.`,
  ringTooLong: (n: number, max: number) => `One outline in this plan has ${num(n)} points. This page reads up to ${num(max)} in one outline.`,
  polygonTooLarge: (editor: string, n: number, max: number) => `One shape in this plan has ${num(n)} points, holes included. ${editor} files on this page hold up to ${num(max)} in one shape.`,
  sh3dTooLarge: (_max: number) => 'This Sweet Home 3D plan is too large for this page to read.',
  tooManyRingPoints: (n: number, max: number) => `The outlines in this plan have ${num(n)} points in all. This page reads up to ${num(max)}.`,
  andMore: (n: number) => `and ${num(n)} more`,
  atLeast: (n: number) => `at least ${num(n)}`,
  cancel: 'Cancel',
  drawing: 'Drawing…',
  drawingLabel: 'Drawing of the plan',
  tooComplexToDraw: 'This plan is too large or complex to draw here.',
  tooLargeToShow: 'The drawing is too large to show here.',
  rendererBug: 'The drawing failed. This is a bug; please report it.',
  viewerBug: 'The check failed. This is a bug; please report it.',
  checkCouldNotRun: (check: 'schema' | 'reference' | 'ring' | 'warnings') => CHECKS[check],
  // Report-link issue text. The body is built only from fixed values and
  // pinned commits; nothing from the visitor's file goes in it.
  issueTitle: (page: string, errorKind: string) => `${page === 'viewer' ? 'Viewer' : 'Converter'} page: ${errorKind}`,
  issueClosing: 'Paste the message from the page here. Attach your file only if you are happy for it to be public.',
  // The renderer's list.
  rendererLeftOut: 'Not drawn',
  rendererLimits: 'Not drawn, or cut short, because of the renderer\'s limits',
  rendererDrawnSimply: 'Drawn simply',
  rendererLayout: 'Layout notes',
  rendererFault: 'Drawn wrongly: a bug in the renderer',
  rendererCount: (n: number, atLeast: boolean) => `${atLeast ? 'At least ' : ''}${plural(n, 'drawing note', 'drawing notes')}`,
  reportIt: 'Report it',
  // Data another editor keeps in the file, which the target cannot use.
  dataOnly: (editor: string) => `Data only ${editor} uses`,
  // Problems found by OFP's checks, in plain terms.
  checks: {
    fileSaysVersion: (found: string, known: string) => `The file says it is OFP ${found}. This page checks OFP ${known}.`,
    missing: (where: string, prop: string) => `${where}: ${prop} is missing.`,
    notAllowed: (where: string, prop: string) => `${where}: ${prop} is not part of OFP.`,
    wrongValue: (where: string, found: string, allowed: string) => `${where} is ${found}; it must be ${allowed}.`,
    oneOf: (where: string, found: string, allowed: string[]) => `${where} is ${found}; it must be one of ${allowed.join(', ')}.`,
    wrongType: (where: string, type: string) => `${where} must be ${TYPES[type] ?? type}.`,
    other: (where: string, message: string) => `${where}: ${message}`,
    // Used inside the other messages, as their first word.
    theFile: 'The file',
  },
} as const
