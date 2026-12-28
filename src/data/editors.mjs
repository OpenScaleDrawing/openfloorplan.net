// The Editors page's entries: one per floor plan editor that OFP converts to
// and from. The page shows them in a random order on each view (Shuffle.astro);
// this file keeps them alphabetical, which is also the order without JavaScript. Each entry's
// words come from the editor's own site and from its converter's notes at the
// pinned commit. `format` is the editor's key in file-formats.mjs.
//
// An editor is listed only once its converter is on the Converters page. An
// editor whose maker has not agreed to be named is not listed at all.

/**
 * @typedef {{
 *   format: 'opencalque' | 'simpledraw' | 'sweethome3d',
 *   name: string,
 *   url: string,
 *   about: string,
 *   carries: string,
 *   intoOfp: string[],
 *   fromOfp: string[],
 *   notes: string[],
 * }} Editor
 */

/** @type {readonly Editor[]} */
export const editors = Object.freeze([
  {
    format: 'opencalque',
    name: 'OpenCalque',
    url: 'https://opencalque.com/',
    about: 'A free, open-source 2D architectural editor that also draws 3D views from the plan. It runs in a browser, or installed on Windows, macOS and Linux.',
    carries: 'Walls, doors, windows, rooms, stairs, railings, furniture, kitchens and levels.',
    intoOfp: [
      'Curved walls become chains of short straight walls (Open Floor Plan 0.0.1 has no curved walls).',
      'Solid railings become low walls. Glass railings and railings on posts stay railings.',
      'Sheet layouts and title blocks, cameras, elevations and schedules are left out.',
      'Layer order and visibility, line styles and patterns are left out. Each element keeps the name of its layer.',
      'A component (a reusable drawing placed in the plan) becomes a plain box of the same size.',
      'Only one page of a drawing with several pages converts (an Open Floor Plan file holds one plan). The report names the others.',
    ],
    fromOfp: [
      'Dining chairs along a table’s long sides are drawn as part of OpenCalque’s table, evenly spaced and with the same number on each side. Chairs at the ends stay separate.',
      'Glazed swinging doors become full-height glass windows (OpenCalque glazes only sliding doors). They come back as glazed doors.',
      'Sash and top-hung windows are drawn as fixed windows (OpenCalque has neither).',
      'Railings are glass, or metal posts with upright bars, whatever they are made of in the plan (OpenCalque’s two kinds). A railing with a gate in it stays a solid wall (OpenCalque’s railings take no gates).',
      'A staircase stays one staircase only if it is a single straight flight, an L with a square landing, or a U with two equal flights, all one width. Any other becomes separate straight flights, each at its height, with a slab for each straight or square landing, except on an upper floor, whose own floor would be cut. Winders and other landings are left out.',
      'Rugs, coffee tables and plants are drawn as labelled rectangles, on the plan only (OpenCalque has no such objects).',
      'Levels are drawn in place, one over another (as OpenCalque shows them).',
    ],
    notes: [
      'Converted files need OpenCalque 2.30 or later.',
    ],
  },
  {
    format: 'simpledraw',
    name: 'SimpleDraw',
    url: 'https://simpledraw.app/',
    about: 'A free online scale drawing editor for floor plans, elevations and site plans, which runs in a browser. A paid tier adds 3D and VR views. SimpleDraw is made by Lexi Creative, which also holds the Open Floor Plan standard.',
    carries: 'Every kind of element, both ways: walls, doors, windows, furniture and kitchens, stairs, text, lines and shapes, compass roses, scale bars, electrical symbols, images and measurements. Into SimpleDraw, rooms and areas come across too, and levels, laid out side by side.',
    intoOfp: [
      'What Open Floor Plan has no place for is kept in the file for SimpleDraw, so converting back restores it. The report lists it where other editors would show it differently.',
    ],
    fromOfp: [
      'Winders become straight steps, turns other than 90° become flat landings, and a flight of one step is left out (SimpleDraw has only straight stairs and flat landings).',
      'Every wall is the same height (SimpleDraw has no height per wall).',
      'Railings are drawn on the plan only (SimpleDraw has no railings in 3D).',
      'A worktop comes across only where it matches the units under it (in SimpleDraw, each unit draws its own worktop).',
      'Bar stools, TVs, rugs and plants are labelled outlines, on the plan only (SimpleDraw has no such items).',
    ],
    notes: [],
  },
  {
    format: 'sweethome3d',
    name: 'Sweet Home 3D',
    url: 'https://www.sweethome3d.com/',
    about: 'A free, open-source interior design editor: draw the plan of a home, furnish it, and see it in 3D. It runs on Windows, macOS, Linux, iOS and Android, and online in a browser.',
    carries: 'Walls, doors, windows, rooms, furniture, kitchens, stairs, railings, levels, text and measurements.',
    intoOfp: [
      'Round walls become chains of short straight walls (Open Floor Plan 0.0.1 has no curved walls), and a sloped wall takes its higher height.',
      'Rooms come across without a room type (Sweet Home 3D has no room types). They keep their names.',
      'Each piece’s type comes only from its catalog ID, never its name. A piece whose ID says nothing, such as a newer catalog piece or one from another library, becomes a general item, with its name kept.',
      '3D models, textures, cameras and background images are left out.',
      'Furniture groups are split into their pieces, each tagged with the group’s name.',
      'A staircase comes across as a general item, with its hole in the floor above where possible (Sweet Home 3D keeps a staircase’s shape only in its 3D model).',
    ],
    fromOfp: [
      'Furniture, doors and windows become the closest pieces from the catalog that comes with Sweet Home 3D, sized to match.',
      'Each flight of stairs becomes Sweet Home 3D’s straight staircase, with a plain block for each landing. Each flight shows 12 steps, whatever the plan says (Sweet Home 3D’s staircase has 12).',
      'Swinging doors open as far as the plan says. Sliding doors and windows come across closed.',
      'Some kinds of window and door opening, such as top-hung, have no match, and come across without their opening.',
      'Railings become Sweet Home 3D’s catalog railing, whatever they are made of.',
      'Of floor and wall finishes, only their colors come across. Worktops are plain boxes.',
      'Images, scale bars and tags are left out.',
    ],
    notes: [],
  },
]);
