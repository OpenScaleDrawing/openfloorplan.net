// Words only the viewer sets at run time. See copy/common.ts.

import { aFormat } from './common.ts'

const num = (n: number): string => n.toLocaleString('en-US')
const problems = (n: number): string => `${num(n)} ${n === 1 ? 'problem' : 'problems'}`

export const viewer = {
  browserTooOld: 'This browser can\'t run the viewer. Try an up-to-date browser.',
  checking: 'Checking and drawing…',
  valid: (version: string) => `Valid OFP ${version}`,
  invalid: (version: string, n: number) => `Not valid OFP ${version}: ${problems(n)}`,
  liveValid: 'Valid. Drawn below.',
  liveInvalid: (n: number) => `Not valid: ${problems(n)}. Drawn below.`,
  otherFormat: (format: string) => `This is ${aFormat(format)} file, not an Open Floor Plan file.`,
  tooSlow: 'Checking took longer than 30 seconds and was stopped.',
  preparing: 'Preparing the SVG…',
  couldNotPrepare: 'The SVG could not be prepared. Try again.',
  couldNotReread: 'The file could not be read again. Choose it again.',
  warnings: (n: number) => `${num(n)} ${n === 1 ? 'warning' : 'warnings'}`,
} as const
