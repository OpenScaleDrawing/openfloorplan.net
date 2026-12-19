// The formats on the home page's star diagram, from the home page copy brief
// (TASK-010, 2026-12-19). Statuses: 'built' (works today), 'preview' (built,
// rough, will change with the format), 'being-built' and 'possible' (the
// format can carry it; nothing built). Gridsnap, SpacePlanner and
// openfloorplan.app stay off until their makers agree.

/**
 * @typedef {{ name: string, direction: 'in' | 'out' | 'both',
 *   method: 'converter' | 'renderer' | 'ai' | 'either',
 *   status: 'built' | 'preview' | 'being-built' | 'possible' }} Format
 * @type {Format[]}
 */
export const formats = [
  { name: 'OpenCalque', direction: 'both', method: 'converter', status: 'preview' },
  { name: 'SimpleDraw', direction: 'both', method: 'converter', status: 'preview' },
  { name: 'Sweet Home 3D', direction: 'both', method: 'converter', status: 'preview' },
  { name: 'Floorplanner (FML)', direction: 'both', method: 'converter', status: 'possible' },
  { name: 'DXF', direction: 'both', method: 'converter', status: 'possible' },
  { name: 'Photo or image of a floor plan', direction: 'in', method: 'ai', status: 'possible' },
  { name: 'PDF or PNG', direction: 'in', method: 'ai', status: 'possible' },
  { name: 'Room scans', direction: 'in', method: 'either', status: 'possible' },
  { name: 'SVG plan drawing', direction: 'out', method: 'renderer', status: 'preview' },
  { name: 'PDF', direction: 'out', method: 'converter', status: 'possible' },
  { name: '3D models', direction: 'out', method: 'converter', status: 'possible' },
  { name: 'VR experiences', direction: 'out', method: 'converter', status: 'possible' },
  { name: 'Photorealistic renders', direction: 'out', method: 'ai', status: 'possible' },
];
