// The home page's star diagram: where you can start (left) and what you can
// do next (right), as actions. From the home page copy brief (TASK-010) and
// Diarmid's review of 2026-12-19/20.
//
// Order (Diarmid, 2026-12-20). Left: what works today first, then the most
// common starting points. Right: 2D, then 3D, then immersive, and within
// each the outputs most editors give first. Editing is a round trip, not an
// output, so its box ('round') sits below Open Floor Plan. The diagram
// puts future items last. Each box shows only its label; its
// status shows in its outline and its details open in a pop-up.
//
// Statuses: 'built' (works today), 'preview' (built, rough, will change with
// the format), 'being-built' and 'future' (nothing built yet).
// SpacePlanner and openfloorplan.app stay off until their makers agree.
// No native renderer is promised for outputs an editor already gives
// (Diarmid, 2026-12-20).
// An AI route stays 'future' until we publish examples as proof and sample
// prompts; then it becomes 'preview' (Diarmid, 2026-12-20).
//
// "Via floor plan editors" means: convert the plan into an editor, then use
// that editor's own export. Each editor listed was checked on 2026-12-19
// (ofp-workspace claude/reports/TASK-010/fact-check-home-routes.md):
// - Gridsnap (all free): PDF, PNG, DXF, DWG and GLB export (GLB with materials
//   needs Pro), 3D view and first-person walkthrough: gridsnap.app/features/,
//   /pricing/ and /help/3d-view/, read 2026-12-30.
// - OpenCalque: SVG, DXF, PDF and PNG export.
// - SimpleDraw: PNG free; PDF, and 3D view, first-person walkthrough and
//   VR, with Plus.
// - OpenCalque 3D view: Diarmid, 2026-12-20.
// - Sweet Home 3D: PDF, OBJ 3D models, "Create photo" renders, 3D virtual
//   visit; free. SVG export not confirmed, so not listed.

/**
 * @typedef {'built' | 'preview' | 'being-built' | 'future'} Status
 * @typedef {{ name: string, paid?: boolean, note?: string }} EditorRef
 * @typedef {{
 *   label: string,
 *   direction: 'in' | 'out' | 'round',
 *   status: Status,
 *   text: string,
 *   editors?: EditorRef[],
 *   after?: string,
 * }} Item
 */

/** The floor plan editors OFP converts to and from today. */
export const editors = ['Gridsnap', 'OpenCalque', 'SimpleDraw', 'Sweet Home 3D'];

const all = () => editors.map((name) => ({ name }));

/** @type {Item[]} */
export const items = [
  {
    label: 'Draw a plan in a floor plan editor',
    direction: 'in',
    status: 'preview',
    text: 'So far we have converters for plans drawn in these editors:',
    editors: all(),
    after: 'We are working to add more.',
  },
  {
    label: 'Start from an image of a floor plan',
    direction: 'in',
    status: 'future',
    text: 'AI models, such as Claude Opus and OpenAI’s Sol and Astra, can turn an image of a floor plan into an OFP file with good accuracy and precision. We are working on prompting guidelines and examples to help you get the best results.',
  },
  {
    label: 'Start from a DXF (CAD) drawing',
    direction: 'in',
    status: 'future',
    text: 'A DXF drawing holds lines, but not what they mean. AI models can work out the walls, doors and rooms from it, as they do from images. We don’t have guidance or examples for this yet.',
  },
  {
    label: 'Start from a room scan',
    direction: 'in',
    status: 'future',
    text: 'Phones and laser scanners can measure a room. Our vision is that room-scanning apps save their scans as OFP, or that we convert what they output into OFP. Nothing is built yet.',
  },
  {
    label: 'Scan with a mixed reality headset',
    direction: 'in',
    status: 'future',
    text: 'Mixed reality headsets such as the Meta Quest 3 can scan a room. We hope to be able to convert those scans into OFP, so you can edit the plan in a floor plan editor, or use it in mixed reality.',
  },
  {
    label: 'Start from photos of a room',
    direction: 'in',
    status: 'future',
    text: 'AI models can create a rough floor plan from a few ordinary photos of a room. The result usually needs some adjustments to get the dimensions and details right, but a rough draft in Open Floor Plan format makes a great starting point.',
  },
  {
    label: 'Make an image of the plan',
    direction: 'out',
    status: 'preview',
    text: 'Several of the editors we convert to can save a plan as an image, including:',
    editors: [{ name: 'Gridsnap', note: 'PNG' }, { name: 'OpenCalque', note: 'PNG or SVG' }, { name: 'SimpleDraw', note: 'PNG' }],
    after: 'Our own free renderer also lets you view any OFP file in your browser, or save it as an SVG.',
  },
  {
    label: 'Print or share it as a PDF',
    direction: 'out',
    status: 'preview',
    text: 'Several of the editors we convert to can save a plan as a PDF, including:',
    editors: [{ name: 'Gridsnap' }, { name: 'OpenCalque' }, { name: 'SimpleDraw', paid: true }, { name: 'Sweet Home 3D' }],
  },
  {
    label: 'Open it in CAD (DXF)',
    direction: 'out',
    status: 'preview',
    text: 'Going via Gridsnap or OpenCalque, with our converters, you can save the plan as a DXF drawing to open in a CAD package or share with your architect.',
  },
  {
    label: 'Make edits and corrections in a floor plan editor',
    direction: 'round',
    status: 'preview',
    text: 'Open the plan in a floor plan editor to change it, or to correct anything an AI tool got wrong. So far we have converters into these editors:',
    editors: all(),
    after: 'We are working to add more.',
  },
  {
    label: 'View it in 3D',
    direction: 'out',
    status: 'preview',
    text: 'Several of the editors we convert to can show a plan in 3D, including:',
    editors: [{ name: 'Gridsnap' }, { name: 'OpenCalque' }, { name: 'SimpleDraw', paid: true }, { name: 'Sweet Home 3D' }],
  },
  {
    label: 'Walk through it in 3D',
    direction: 'out',
    status: 'preview',
    text: 'Some of the editors we convert to let you walk through a plan in 3D, including:',
    editors: [{ name: 'Gridsnap' }, { name: 'SimpleDraw', paid: true }, { name: 'Sweet Home 3D' }],
  },
  {
    label: 'Create a 3D model',
    direction: 'out',
    status: 'preview',
    text: 'Going via Gridsnap (GLB) or Sweet Home 3D (OBJ), with our converters, you can export the plan as a 3D model for other 3D software.',
    after: 'Some AI models can also generate a 3D model from an OFP file. We don’t have guidance or examples for this yet.',
  },
  {
    label: 'Create photorealistic renders',
    direction: 'out',
    status: 'preview',
    text: 'Going via Sweet Home 3D, with our converter, you can create photorealistic images of the plan.',
    after: 'You can also take a screenshot of the 3D view in an editor such as Gridsnap, OpenCalque or SimpleDraw and turn it into a photorealistic image with an AI image tool such as Nano Banana.',
  },
  {
    label: 'Walk through it in VR',
    direction: 'out',
    status: 'preview',
    text: 'SimpleDraw, one of the editors we convert to, lets you walk through a plan in VR, with SimpleDraw Plus.',
  },
  {
    label: 'View it in mixed reality',
    direction: 'out',
    status: 'future',
    text: 'A mixed reality headset could lay a plan over the real room, or show you what your room will look like with a wall knocked through. Nothing is built for this yet, but we are excited about the potential.',
  },
];
