// The tool pages' own words, written into their HTML at build time: labels,
// buttons, the stated limits, preview marks. With copy/common.ts,
// copy/converter.ts and copy/viewer.ts, and the components' intro, caveats
// and privacy slots, this is all the pages' copy.

const fmt = (n: number): string => n.toLocaleString('en-US')

export const staticCopy = {
  banner: 'Preview build: a converter here is pinned to an unmerged commit.',
  unsupported: {
    converter: 'This browser can\'t run the converter. Try an up-to-date browser.',
    viewer: 'This browser can\'t run the viewer. Try an up-to-date browser.',
  },
  drop: 'Choose a file, or drop one here',
  limits: {
    title: 'Limits',
    fileBytes: (mb: number) => `Files up to ${fmt(mb)} MB`,
    homeXml: (mb: number) => `Sweet Home 3D plans up to ${fmt(mb)} MB unpacked`,
    elements: (n: number) => `Up to ${fmt(n)} elements (walls, doors, rooms and so on) in a file`,
    editorElements: (editor: string, n: number) => `${editor} files: up to ${fmt(n)} elements, read or written`,
    rings: (one: number, all: number) => `Up to ${fmt(one)} points in one outline, and ${fmt(all)} in all`,
    editorPolygon: (editor: string, n: number) => `${editor} files: up to ${fmt(n)} points in one shape, holes included`,
    time: {
      converter: (s: number) => `${s} seconds for a conversion, and ${s} for each drawing`,
      viewer: (s: number) => `${s} seconds to check a file, and ${s} to draw it`,
    },
    svg: (m: number) => `Drawings up to ${fmt(m)} million characters of SVG are shown on the page`,
  },
  preview: 'Preview',
  previewOption: (name: string) => `${name} (preview)`,
  version: 'version',
  rendererLine: 'Drawn by the OFP renderer',
  reportThis: 'Report this',
  converter: {
    banner: 'These converters are previews. They are early, they will change as Open Floor Plan develops, and a conversion may have bugs. Check what each conversion left out, and report anything that goes wrong.',
    intro: 'Convert a floor plan between Open Floor Plan, SimpleDraw, OpenCalque and Sweet Home 3D, in any direction. Choose your file, then the format you want.',
    privacy: 'Your file stays in your browser. We do not receive it.',
    convertTo: 'Convert to',
    chooseFormat: 'Choose a format',
    convert: 'Convert',
    cancel: 'Cancel',
    download: 'Download the converted file',
    drawingLabel: 'Drawing of the converted plan',
    convertersTitle: 'The converters',
    lossesLink: 'Everything this converter leaves out',
    viewerLink: 'Check or view an Open Floor Plan file on the Viewer page',
  },
  viewer: {
    intro: 'Choose an Open Floor Plan file to check that it is valid and see it drawn.',
    privacy: 'Your file stays in your browser. We do not receive it.',
    cancel: 'Cancel',
    converterLink: 'Convert it to Open Floor Plan on the Converters page',
    checksLine: 'Checks',
    fit: 'Fit',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    drawingLabel: 'Drawing of the plan',
    downloadSvg: 'Download SVG',
  },
  /** The privacy page's paragraph about the tool pages, in its parts; each part is a whole sentence. */
  privacyPage: {
    converters: 'Files you convert on the Converters page stay in your browser, and we do not receive them. We count each conversion, recording only the formats and whether it worked.',
    viewer: 'Files you view on the Viewer page stay in your browser, and we do not receive them. We count each file viewed, recording only whether it was valid and drawn.',
    common: 'Nothing from your file is sent with a count.',
  },
} as const
