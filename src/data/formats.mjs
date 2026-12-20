// The home page's star diagram: where you can start (left) and what you can
// do next (right), as actions. From the home page copy brief (TASK-010) and
// Diarmid's review of 2026-12-19/20. Each box shows only its label; its
// status shows in its outline and its details open in a pop-up.
//
// Statuses: 'built' (works today), 'preview' (built, rough, will change with
// the format), 'being-built' and 'future' (nothing built yet). Gridsnap,
// SpacePlanner and openfloorplan.app stay off until their makers agree.
// No native renderer is promised for outputs an editor already gives
// (Diarmid, 2026-12-20).
//
// "Via floor plan editors" means: convert the plan into an editor, then use
// that editor's own export. Each editor listed was checked on 2026-12-19
// (ofp-workspace claude/reports/TASK-010/fact-check-home-routes.md):
// - OpenCalque: SVG, DXF, PDF and PNG export.
// - SimpleDraw: PNG free; PDF, and 3D view and VR walkthrough, with Plus.
// - Sweet Home 3D: PDF, OBJ 3D models, "Create photo" renders, 3D virtual
//   visit; free. SVG export not confirmed, so not listed.

/**
 * @typedef {'built' | 'preview' | 'being-built' | 'future'} Status
 * @typedef {{ name: string, paid?: boolean, note?: string }} EditorRef
 * @typedef {{
 *   label: string,
 *   direction: 'in' | 'out',
 *   status: Status,
 *   text?: string,
 *   editorsIntro?: string,
 *   editors?: EditorRef[],
 *   moreEditors?: boolean,
 *   also?: string,
 * }} Item
 */

/** The floor plan editors OFP converts to and from today. */
export const editors = ['OpenCalque', 'SimpleDraw', 'Sweet Home 3D'];

const all = () => editors.map((name) => ({ name }));
const VIA = 'Via a floor plan editor: convert the plan into one of these, then use its own export.';

/** @type {Item[]} */
export const items = [
  {
    label: 'Draw a plan in a floor plan editor',
    direction: 'in',
    status: 'preview',
    editorsIntro: 'Converters from these editors:',
    editors: all(),
    moreEditors: true,
  },
  {
    label: 'Start from an image of a floor plan',
    direction: 'in',
    status: 'future',
    text: 'AI would read a photo, scan or PDF of a floor plan and write it as an OFP file.',
  },
  {
    label: 'Start from photos of a room',
    direction: 'in',
    status: 'future',
    text: 'AI would work out a room’s plan from ordinary photos of it.',
  },
  {
    label: 'Start from a room scan',
    direction: 'in',
    status: 'future',
    text: 'A plan from a phone or laser room scan, by AI or a converter.',
  },
  {
    label: 'Start from a DXF (CAD) drawing',
    direction: 'in',
    status: 'future',
    text: 'A DXF drawing has lines, but not what they mean, so AI would work out the walls, doors and rooms.',
  },
  {
    label: 'Keep working in another floor plan editor',
    direction: 'out',
    status: 'preview',
    editorsIntro: 'Converters to these editors:',
    editors: all(),
    moreEditors: true,
  },
  {
    label: 'Print or share it as a PDF',
    direction: 'out',
    status: 'preview',
    editorsIntro: VIA,
    editors: [{ name: 'OpenCalque' }, { name: 'SimpleDraw', paid: true }, { name: 'Sweet Home 3D' }],
  },
  {
    label: 'Make an image of the plan',
    direction: 'out',
    status: 'preview',
    editorsIntro: VIA,
    editors: [{ name: 'OpenCalque', note: 'PNG or SVG' }, { name: 'SimpleDraw', note: 'PNG' }],
    also: 'Or draw it as SVG with the OFP renderer (preview).',
  },
  {
    label: 'Open it in CAD (DXF)',
    direction: 'out',
    status: 'preview',
    editorsIntro: VIA,
    editors: [{ name: 'OpenCalque' }],
  },
  {
    label: 'Create a 3D model',
    direction: 'out',
    status: 'preview',
    editorsIntro: VIA,
    editors: [{ name: 'Sweet Home 3D', note: 'OBJ' }],
  },
  {
    label: 'Walk through it in 3D',
    direction: 'out',
    status: 'preview',
    editorsIntro: 'Via a floor plan editor: convert the plan into one of these and walk through it there.',
    editors: [{ name: 'SimpleDraw', paid: true }, { name: 'Sweet Home 3D' }],
  },
  {
    label: 'Walk through it in VR',
    direction: 'out',
    status: 'preview',
    editorsIntro: 'Via a floor plan editor: convert the plan into one of these and walk through it there.',
    editors: [{ name: 'SimpleDraw', paid: true }],
  },
  {
    label: 'Create photorealistic renders',
    direction: 'out',
    status: 'preview',
    editorsIntro: VIA,
    editors: [{ name: 'Sweet Home 3D' }],
  },
];
