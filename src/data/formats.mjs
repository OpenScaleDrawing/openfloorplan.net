// The home page's star diagram, from the home page copy brief (TASK-010)
// and Diarmid's review comments of 2026-12-19.
//
// Statuses: 'built' (works today), 'preview' (built, rough, will change with
// the format), 'being-built' and 'future' (the format can carry it; nothing
// built). Gridsnap, SpacePlanner and openfloorplan.app stay off until their
// makers agree.
//
// An output can have several routes. The 'editors' route means: convert the
// plan into a floor plan editor, then use that editor's own export. It is a
// preview because the converters into the editors are previews. Each editor
// listed for an output was checked on 2026-12-19:
// - OpenCalque: SVG, DXF, PDF and PNG export (its source; ofp-workspace
//   claude/reports/TASK-014/converter-feasibility.md).
// - SimpleDraw: PNG free; PDF, and 3D view and VR walkthrough, with Plus
//   (simpledraw.net docs and pricing).
// - Sweet Home 3D: PDF, OBJ 3D models, photorealistic "Create photo" images,
//   3D virtual visit; free (sweethome3d.com features page and user guide).
//   SVG export not confirmed there, so not listed.

/**
 * @typedef {'built' | 'preview' | 'being-built' | 'future'} Status
 * @typedef {{ name: string, status: Status }} Editor
 * @typedef {{ name: string, paid?: boolean }} EditorExport
 * @typedef {{ method: 'converter' | 'renderer' | 'ai' | 'either', status: Status }
 *   | { method: 'editors', status: Status, editors: EditorExport[] }} Route
 * @typedef {{ name: string, direction: 'in' | 'out' | 'both',
 *   routes: Route[], group?: 'editors' }} Format
 */

/**
 * Floor plan editors, shown on the diagram as one group that opens to this
 * list, so the diagram stays the same size as the list grows.
 * @type {Editor[]}
 */
export const editors = [
  { name: 'OpenCalque', status: 'preview' },
  { name: 'SimpleDraw', status: 'preview' },
  { name: 'Sweet Home 3D', status: 'preview' },
];

/** Shown after the list of editors. */
export const moreEditors = 'More editors in progress…';

const OC = { name: 'OpenCalque' };
const SD = { name: 'SimpleDraw' };
const SDpaid = { name: 'SimpleDraw', paid: true };
const SH3D = { name: 'Sweet Home 3D' };

/** @type {Format[]} */
export const formats = [
  { name: 'Floor plan editors', direction: 'both', group: 'editors', routes: [{ method: 'converter', status: 'preview' }] },
  { name: 'Photo or image of a floor plan', direction: 'in', routes: [{ method: 'ai', status: 'future' }] },
  { name: 'Photos of a room', direction: 'in', routes: [{ method: 'ai', status: 'future' }] },
  { name: 'Room scans', direction: 'in', routes: [{ method: 'either', status: 'future' }] },
  { name: 'DXF drawings', direction: 'in', routes: [{ method: 'ai', status: 'future' }] },
  { name: 'SVG plan drawing', direction: 'out', routes: [{ method: 'renderer', status: 'preview' }, { method: 'editors', status: 'preview', editors: [OC] }] },
  { name: 'PDF', direction: 'out', routes: [{ method: 'editors', status: 'preview', editors: [OC, SDpaid, SH3D] }, { method: 'renderer', status: 'future' }] },
  { name: 'Images (PNG)', direction: 'out', routes: [{ method: 'editors', status: 'preview', editors: [OC, SD] }, { method: 'renderer', status: 'future' }] },
  { name: 'DXF', direction: 'out', routes: [{ method: 'editors', status: 'preview', editors: [OC] }, { method: 'renderer', status: 'future' }] },
  { name: '3D models', direction: 'out', routes: [{ method: 'editors', status: 'preview', editors: [SH3D] }, { method: 'renderer', status: 'future' }] },
  { name: '3D walkthroughs', direction: 'out', routes: [{ method: 'editors', status: 'preview', editors: [SDpaid, SH3D] }, { method: 'renderer', status: 'future' }] },
  { name: 'VR walkthroughs', direction: 'out', routes: [{ method: 'editors', status: 'preview', editors: [SDpaid] }, { method: 'renderer', status: 'future' }] },
  { name: 'Photorealistic renders', direction: 'out', routes: [{ method: 'editors', status: 'preview', editors: [SH3D] }, { method: 'ai', status: 'future' }] },
];
