// Words only the converter sets at run time. See copy/common.ts.

const num = (n: number): string => n.toLocaleString('en-US')

const KIND = { lost: 'Left out', changed: 'Changed', appOnly: 'Kept for one editor', info: 'Notes' } as const

export const converter = {
  converting: (step: number, steps: number) => (steps === 1 ? 'Converting…' : `Converting, step ${step} of ${steps}…`),
  ready: (name: string) => `Done. ${name} is ready to download.`,
  readyName: (name: string) => `${name} is ready to download.`,
  tooSlow: 'The conversion took longer than 30 seconds and was stopped.',
  refusedInput: 'This Open Floor Plan file is not valid, so it was not converted. The problems are listed below.',
  refused: 'The converter could not convert this file.',
  notConvertible: 'The converter could not convert something in this file.',
  converterBug: 'The conversion failed. This is a bug in the converter; please report it.',
  newerFormat: (version: number, known: number) => `This file uses version ${version} of its editor's format, and the converter knows versions up to ${known}. It was read as well as possible, so check the result.`,
  migration: (reason: string) => `This file needs updating by its editor (${reason}). It was read as well as possible, so check the result.`,
  stepTitle: (n: number, of: number, from: string, to: string) => (of === 1 ? `${from} to ${to}` : `Step ${n} of ${of}: ${from} to ${to}`),
  total: (n: number, atLeast: boolean) =>
    n === 0 && !atLeast ? 'The converter listed nothing left out or changed.' : `${atLeast ? 'At least ' : ''}${num(n)} ${n === 1 ? 'thing' : 'things'} left out or changed.`,
  stepCount: (n: number, atLeast: boolean) => `${atLeast ? 'at least ' : ''}${num(n)} left out or changed`,
  kindHeading: (kind: keyof typeof KIND, n: number) => `${KIND[kind]} (${num(n)} ${n === 1 ? 'item' : 'items'})`,
  whatsThis: 'What\'s this?',
  /** The summary line's parts after the count, for the kinds that are shown but not counted. */
  kindCount: {
    appOnly: (n: number) => `${num(n)} kept for one editor`,
    info: (n: number) => `${num(n)} ${n === 1 ? 'note' : 'notes'}`,
  },
  failedAt: (step: number, of: number, from: string, to: string) => (of === 1 ? `Converting ${from} to ${to} failed.` : `Step ${step} of ${of} failed: ${from} to ${to}.`),
  wholeFile: 'The file as a whole',
  previewDrawing: 'Drawing your file…',
  noPreview: 'No preview drawing for this file.',
  reread: 'The file could not be read again. Choose it again and retry.',
} as const
