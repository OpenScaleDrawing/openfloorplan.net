// The tool pages' own words, written into their HTML at build time: labels,
// buttons, the stated limits, preview marks. With copy/common.ts,
// copy/converter.ts and copy/viewer.ts, and the components' intro, caveats
// and privacy slots, this is all the pages' copy.

const fmt = (n: number): string => n.toLocaleString('en-GB')

export const staticCopy = {
  banner: '[[preview build: a converter is pinned to an unmerged commit]]',
  unsupported: { converter: '[[this browser cannot run the converter: it needs module workers]]', viewer: '[[this browser cannot run the viewer: it needs module workers]]' },
  drop: '[[drop a file here, or choose one]]',
  limits: {
    fileBytes: (mb: number) => `[[files up to ${fmt(mb)} MB]]`,
    homeXml: (mb: number) => `[[Sweet Home 3D plans that unpack to up to ${fmt(mb)} MB]]`,
    elements: (n: number) => `[[up to ${fmt(n)} elements in an Open Floor Plan, OpenCalque or Sweet Home 3D file]]`,
    simpledrawElements: (n: number) => `[[up to ${fmt(n)} elements in a SimpleDraw file, at either end of a conversion]]`,
    rings: (one: number, all: number) => `[[up to ${fmt(one)} points in one outline, and ${fmt(all)} in all; into SimpleDraw, up to ${fmt(one)} in one polygon, holes included]]`,
    time: (s: number) => `[[${s} seconds for a whole conversion, and for each drawing]]`,
    svg: (m: number) => `[[drawings up to ${fmt(m)} million characters are shown on the page]]`,
  },
  preview: '[[preview]]',
  rendererLine: '[[drawn by the OFP renderer]]',
  reportThis: '[[report this]]',
  converter: {
    intro: '[[convert a floor plan between Open Floor Plan, SimpleDraw, OpenCalque and Sweet Home 3D]]',
    privacy: '[[files you convert stay in your browser; we do not receive them]]',
    convertTo: '[[convert to]]',
    chooseFormat: '[[choose a format]]',
    convert: '[[Convert]]',
    cancel: '[[Cancel]]',
    download: '[[Download]]',
    drawingLabel: '[[drawing of the converted plan]]',
    lossesLink: '[[what this converter does not carry]]',
    viewerLink: '[[check and view an OFP file]]',
  },
  viewer: {
    intro: '[[check an Open Floor Plan file and see its drawing]]',
    privacy: '[[files you view stay in your browser; we do not receive them]]',
    cancel: '[[Cancel]]',
    converterLink: '[[convert it on the converter page]]',
    checksLine: '[[OFP 0.0.1 checks]]',
    fit: '[[Fit]]',
    zoomIn: '[[Zoom in]]',
    zoomOut: '[[Zoom out]]',
    drawingLabel: '[[drawing of the plan]]',
    downloadSvg: '[[Download SVG]]',
  },
  /** The privacy page's paragraph about the tool pages, in its parts. */
  privacyPage: {
    converters: '[[files you convert stay in your browser]]',
    viewer: '[[files you view stay in your browser]]',
    common: '[[we do not receive them]]',
  },
} as const
