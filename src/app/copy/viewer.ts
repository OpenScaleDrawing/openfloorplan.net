// Words only the viewer sets at run time. See copy/common.ts.

export const viewer = {
  browserTooOld: '[[this browser cannot run the viewer: it needs module workers]]',
  checking: '[[checking and drawing]]',
  valid: (version: string) => `[[Valid OFP ${version}]]`,
  invalid: (version: string, n: number) =>
    n === 1 ? `[[Not valid OFP ${version}: 1 problem]]` : `[[Not valid OFP ${version}: ${n} problems]]`,
  liveValid: '[[valid; drawn]]',
  liveInvalid: (n: number) => (n === 1 ? '[[not valid: 1 problem; drawn]]' : `[[not valid: ${n} problems; drawn]]`),
  otherFormat: (format: string) => `[[this is a ${format} file; the converter page reads it]]`,
  tooSlow: '[[checking took longer than 30 seconds and was stopped]]',
  preparing: '[[preparing…]]',
  couldNotPrepare: '[[could not prepare the SVG; try again]]',
  couldNotReread: '[[could not read the file again]]',
} as const
