// The formats on the home page's star diagram. PLACEHOLDER: the real list
// comes from the home page copy brief. Nothing here is published until then.

/**
 * @typedef {{ name: string, direction: 'in' | 'out', method: 'converter' | 'ai',
 *   status: 'built' | 'being-built' | 'possible' }} Format
 * @type {Format[]}
 */
export const formats = [
  { name: 'Placeholder input A', direction: 'in', method: 'converter', status: 'being-built' },
  { name: 'Placeholder photo of a plan', direction: 'in', method: 'ai', status: 'possible' },
  { name: 'Placeholder output A', direction: 'out', method: 'converter', status: 'possible' },
];
