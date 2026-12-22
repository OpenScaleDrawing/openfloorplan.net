// Words the two tool pages share and set at run time. Every visitor-facing
// string the app writes comes from copy/; the placeholders in [[…]] are
// replaced with approved words before a tool page is published, and a
// production build fails on any left in a published page's copy.

export const common = {
  reading: (name: string) => `[[reading ${name}]]`,
  readAs: (format: string) => `[[read as ${format}]]`,
  browserTooOld: '[[this browser cannot run the converter: it needs module workers]]',
  noDeflateRaw: '[[this browser cannot read zipped .sh3d files]]',
  notOfp: '[[this is not an OFP file]]',
  noneOfTheFormats: '[[this file is none of the formats this page reads]]',
  notJson: '[[this file is not JSON, and not Sweet Home 3D XML]]',
  unreadableZip: '[[could not be read]]',
  oldSweetHome3d: '[[this is a Sweet Home 3D file from a version older than 1.3; open and save it in a newer Sweet Home 3D first]]',
  ofpPackage: '[[this is an OFP package; this page reads a single .ofp.json file]]',
  unreadable: '[[the file could not be read]]',
  hintVersionNotText: '[[looks like OFP, but its version is not text]]',
  hintNoVersion: '[[looks like OFP, but has no version]]',
  tooLargeBytes: (bytes: number, max: number) => `[[the file is ${bytes} bytes; this page reads up to ${max}]]`,
  homeXmlTooLarge: (max: number) => `[[the plan inside this Sweet Home 3D file unpacks to more than ${max} bytes; this page reads up to ${max}]]`,
  tooManyElements: (n: number, max: number) => `[[the file holds ${n} elements; this page reads up to ${max}]]`,
  ringTooLong: (n: number, max: number) => `[[the file has a ring of ${n} points; this page reads up to ${max} in one ring]]`,
  polygonTooLarge: (n: number, max: number) => `[[the file has a polygon of ${n} points, holes included; SimpleDraw reads up to ${max} in one polygon]]`,
  sh3dTooLarge: (max: number) => `[[this Sweet Home 3D file is too large for this page, which reads up to ${max} elements]]`,
  tooManyRingPoints: (n: number, max: number) => `[[the file has ${n} ring points; this page reads up to ${max}]]`,
  andMore: (n: number) => `[[and ${n} more]]`,
  atLeast: (n: number) => `[[at least ${n}]]`,
  cancel: '[[Cancel]]',
  drawing: '[[drawing…]]',
  drawingLabel: '[[drawing of the plan]]',
  tooComplexToDraw: '[[too large or complex to draw here]]',
  tooLargeToShow: '[[the drawing is too large to show here]]',
  rendererBug: '[[this is a bug in the renderer; please report it]]',
  checkCouldNotRun: (check: 'schema' | 'reference' | 'ring' | 'warnings') => `[[the ${check} check could not run on this file]]`,
  // Report-link issue text. The body is built only from fixed values and
  // pinned commits; nothing from the visitor's file goes in it.
  issueTitle: (page: string, errorKind: string) => `[[${page}: ${errorKind}]]`,
  issueClosing: '[[paste the message here; attach the file if you choose]]',
  // The renderer's list.
  rendererLeftOut: '[[left out]]',
  rendererLimits: '[[left out or cut short by the renderer\'s limits]]',
  rendererDrawnSimply: '[[drawn simply]]',
  rendererLayout: '[[layout notes]]',
  rendererFault: '[[the renderer got this wrong; please report it]]',
  rendererCount: (n: number, atLeast: boolean) => (atLeast ? `[[at least ${n} left out]]` : `[[${n} left out]]`),
  reportIt: '[[report it]]',
  // Data another app keeps in the file, which the target cannot use.
  dataOnly: (app: string) => `[[data only ${app} can use]]`,
  // Problems found by OFP's checks, in plain terms.
  checks: {
    fileSaysVersion: (found: string, known: string) => `[[the file says OFP ${found}; this page checks ${known}]]`,
    missing: (where: string, prop: string) => `[[${where}: ${prop} is missing]]`,
    notAllowed: (where: string, prop: string) => `[[${where}: ${prop} is not part of OFP]]`,
    wrongValue: (where: string, found: string, allowed: string) => `[[${where} is ${found}; it must be ${allowed}]]`,
    oneOf: (where: string, found: string, allowed: string[]) => `[[${where} is ${found}; it must be one of ${allowed.join(', ')}]]`,
    wrongType: (where: string, type: string) => `[[${where} must be ${type}]]`,
    other: (where: string, message: string) => `[[${where}: ${message}]]`,
    // Used inside the other placeholders, so not one of its own.
    theFile: 'the file',
  },
} as const
