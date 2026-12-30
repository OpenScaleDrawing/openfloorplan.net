// The file formats the converter page reads and writes. The format picker,
// detection, the converter list, output names and report links all read this
// list. (The home page's star diagram has its own data, in formats.mjs.)
//
// Fields:
// - key: the format's id in the app, in events and in report links.
// - name: the format's name as the page shows it.
// - extensions: the endings a file of this format may have, longest first;
//   names.ts strips the first that matches.
// - extension: the ending the page writes.
// - mime: the download's media type.
// - ns: the namespace the format's app keeps its own data under in an OFP
//   file's `extensions`, or null for OFP itself.
// - component: the pinned component (converters.json) whose code reads and
//   writes the format.
// - repo: the OpenScaleDrawing repository that component comes from; report
//   links for its errors go there.
// - losses: where the converter describes what it loses, for a step that
//   cannot list everything: a file in the repo and its heading for each
//   direction, or null where the step is complete.

/**
 * @typedef {'ofp' | 'simpledraw' | 'gridsnap' | 'opencalque' | 'sweethome3d'} FormatKey
 * @typedef {{ path: string, toOfp: string | null, fromOfp: string | null }} Losses
 * @typedef {{
 *   key: FormatKey,
 *   name: string,
 *   extensions: string[],
 *   extension: string,
 *   mime: string,
 *   ns: string | null,
 *   component: 'spec' | 'simpledraw' | 'labs',
 *   repo: 'OpenFloorPlan' | 'ofp-converters' | 'ofp-labs',
 *   losses: Losses | null,
 * }} FileFormat
 */

/** @type {readonly FileFormat[]} */
export const fileFormats = Object.freeze([
  {
    key: 'ofp',
    name: 'Open Floor Plan',
    extensions: ['.ofp.json', '.json'],
    extension: '.ofp.json',
    mime: 'application/json',
    ns: null,
    component: 'spec',
    repo: 'OpenFloorPlan',
    losses: null,
  },
  {
    key: 'simpledraw',
    name: 'SimpleDraw',
    extensions: ['.simpledraw.json', '.json'],
    extension: '.json',
    mime: 'application/json',
    ns: 'simpledraw',
    component: 'simpledraw',
    repo: 'ofp-converters',
    // Both directions list everything they do not carry.
    losses: null,
  },
  {
    key: 'gridsnap',
    name: 'Gridsnap',
    extensions: ['.gridsnap.json', '.json'],
    extension: '.gridsnap.json',
    mime: 'application/json',
    ns: 'gridsnap',
    component: 'labs',
    repo: 'ofp-labs',
    losses: { path: 'gridsnap/README.md', toOfp: 'Gridsnap → OFP', fromOfp: 'OFP → Gridsnap' },
  },
  {
    key: 'opencalque',
    name: 'OpenCalque',
    extensions: ['.opencalque', '.json'],
    extension: '.opencalque',
    mime: 'application/json',
    ns: 'opencalque',
    component: 'labs',
    repo: 'ofp-labs',
    losses: { path: 'opencalque/README.md', toOfp: 'What is lost each way', fromOfp: null },
  },
  {
    key: 'sweethome3d',
    name: 'Sweet Home 3D',
    extensions: ['.sh3d'],
    extension: '.sh3d',
    mime: 'application/octet-stream',
    ns: 'sweethome3d',
    component: 'labs',
    repo: 'ofp-labs',
    losses: { path: 'sweethome3d/README.md', toOfp: 'Sweet Home 3D → OFP', fromOfp: 'OFP → Sweet Home 3D' },
  },
]);

/** @param {string} key */
export const fileFormat = (key) => {
  const f = fileFormats.find((x) => x.key === key);
  if (!f) throw new Error(`unknown file format: ${key}`);
  return f;
};

/** The extension namespaces of the four apps. */
export const appNamespaces = fileFormats.flatMap((f) => (f.ns ? [f.ns] : []));
