// The home page's star diagram, from the home page copy brief (TASK-010)
// and Diarmid's review comments of 2026-12-19.
//
// Statuses: 'built' (works today), 'preview' (built, rough, will change with
// the format), 'being-built' and 'future' (the format can carry it; nothing
// built). Gridsnap, SpacePlanner and openfloorplan.app stay off until their
// makers agree.

/**
 * @typedef {'built' | 'preview' | 'being-built' | 'future'} Status
 * @typedef {{ name: string, status: Status }} Editor
 * @typedef {{ name: string, direction: 'in' | 'out' | 'both',
 *   method: 'converter' | 'renderer' | 'ai' | 'either',
 *   status: Status, group?: 'editors' }} Format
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

/** @type {Format[]} */
export const formats = [
  { name: 'Floor plan editors', direction: 'both', method: 'converter', status: 'preview', group: 'editors' },
  { name: 'Photo or image of a floor plan', direction: 'in', method: 'ai', status: 'future' },
  { name: 'Photos of a room', direction: 'in', method: 'ai', status: 'future' },
  { name: 'Room scans', direction: 'in', method: 'either', status: 'future' },
  { name: 'DXF drawings', direction: 'in', method: 'ai', status: 'future' },
  { name: 'SVG plan drawing', direction: 'out', method: 'renderer', status: 'preview' },
  { name: 'PDF', direction: 'out', method: 'renderer', status: 'future' },
  { name: 'DXF', direction: 'out', method: 'renderer', status: 'future' },
  { name: '3D models', direction: 'out', method: 'renderer', status: 'future' },
  { name: 'VR experiences', direction: 'out', method: 'renderer', status: 'future' },
  { name: 'Photorealistic renders', direction: 'out', method: 'ai', status: 'future' },
];
