// Words only the converter page sets at run time. See copy/common.ts.

export const converter = {
  converting: (step: number, steps: number) => `[[converting, step ${step} of ${steps}]]`,
  ready: (name: string) => `[[ready: ${name}]]`,
  tooSlow: '[[the conversion took longer than 30 seconds and was stopped]]',
  refusedInput: '[[the OFP file is not valid, so it was not converted]]',
  refused: '[[the converter could not convert this file]]',
  notConvertible: '[[the converter could not convert something in this file]]',
  converterBug: '[[the converter failed; this is a bug, please report it]]',
  newerFormat: (version: number, known: number) => `[[this file is format ${version}; the converter knows up to ${known}, so it was read with best effort]]`,
  migration: (reason: string) => `[[this file needs updating by its app: ${reason}; it was read with best effort]]`,
} as const
