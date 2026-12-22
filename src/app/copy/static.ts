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
  dropAnother: 'Choose another file, or drop one here',
  limits: {
    title: 'Limits',
    fileBytes: (mb: number) => `Files up to ${fmt(mb)} MB`,
    homeXml: (mb: number) => `Sweet Home 3D plans up to ${fmt(mb)} MB unpacked`,
    elements: {
      // Sweet Home 3D's size is measured differently, so its files are not named here.
      converter: (n: number) => `Up to ${fmt(n)} elements (walls, doors, rooms and so on) in an Open Floor Plan or OpenCalque file`,
      viewer: (n: number) => `Up to ${fmt(n)} elements (walls, doors, rooms and so on) in a file`,
    },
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
    intro: 'Convert a floor plan between Open Floor Plan, SimpleDraw, OpenCalque and Sweet Home 3D, in any direction. Choose your file, then the format you want. After converting, the page lists what the conversion left out or changed. Between two editors, the plan goes through Open Floor Plan, so the list has two steps.',
    privacy: 'Your file stays in your browser. We do not receive it.',
    convertTo: 'Convert to',
    chooseFormat: 'Choose a format',
    convert: 'Convert',
    cancel: 'Cancel',
    download: 'Download the converted file',
    previewLabel: 'Your file, drawn',
    previewNote: 'Check this is the plan you meant to convert.',
    previewOpen: 'Open it in a new window',
    convertersTitle: 'The converters',
    lossesLink: 'What this converter leaves out',
    viewerLink: 'Check or view an Open Floor Plan file on the Viewer page',
  },
  viewer: {
    intro: 'Choose an Open Floor Plan file to check it with OFP 0.0.1\'s published checks and see it drawn. The drawing is a preview. For a file from a floor plan editor, convert it first on the Converters page.',
    privacy: 'Your file stays in your browser. We do not receive it.',
    cancel: 'Cancel',
    converterLink: 'Convert it to Open Floor Plan on the Converters page',
    checksLine: 'Checked with OFP 0.0.1\'s published checks,',
    fit: 'Fit',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    drawingLabel: 'Drawing of the plan',
    downloadSvg: 'Download SVG',
  },
  /** The privacy page's paragraph about the tool pages, in its parts; each part is a whole sentence. */
  privacyPage: {
    converters: 'Files you convert on the Converters page stay in your browser, and we do not receive them. Each conversion is counted as a visit, named by its two formats and whether it succeeded, was refused or failed.',
    viewer: 'Files you view on the Viewer page stay in your browser, and we do not receive them. Each file viewed is counted as a visit, named by whether it was drawn, drawn with problems found, or not drawn.',
    common: 'Nothing from your file is part of the count.',
  },
} as const
