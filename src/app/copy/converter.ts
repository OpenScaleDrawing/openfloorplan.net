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
  stepTitle: (n: number, of: number, from: string, to: string) => `[[step ${n} of ${of}: ${from} to ${to}]]`,
  total: (n: number, atLeast: boolean) => (atLeast ? `[[at least ${n} things lost or changed]]` : `[[${n} things lost or changed]]`),
  stepCount: (n: number, atLeast: boolean) => (atLeast ? `[[at least ${n}]]` : `[[${n}]]`),
  kind: { lost: '[[left out]]', changed: '[[changed]]', appOnly: '[[kept for its own app only]]', info: '[[notes]]' },
  notComplete: '[[this converter does not yet list everything it loses]]',
  failedAt: (step: number, of: number, from: string, to: string) => `[[step ${step} of ${of} failed: ${from} to ${to}]]`,
  reread: '[[could not read the file again; choose it again]]',
} as const
