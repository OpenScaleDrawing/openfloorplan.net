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
    carries: 'Walls, doors, windows, rooms, stairs, furniture and levels.',
    intoOfp: [
      'Curved walls become chains of short straight walls.',
      'Sheet layouts and title blocks, cameras, elevations and schedules are left out.',
      'Layer order and visibility, line styles and patterns are left out. Each element keeps the name of its layer.',
      'A component (a reusable drawing placed in the plan) becomes a plain box of the same size.',
    ],
    fromOfp: [
      'Railings become thin solid walls.',
      'Door and window types OpenCalque does not have are drawn as the nearest one: sash and top-hung windows as casements.',
      'Stairs with winders, or more than one turn, become straight flights.',
      'Furniture OpenCalque has no kind for is drawn as a rectangle with its name.',
      'Levels are drawn in place, one over another, as OpenCalque shows them.',
    ],
    notes: [
      'Written for files saved by OpenCalque 2.23.0. Files from other versions are read as best we can, and the report says what may be wrong.',
    ],
  },
  {
    format: 'simpledraw',
    name: 'SimpleDraw',
    url: 'https://simpledraw.app/',
    about: 'A free online scale drawing editor for floor plans, elevations and site plans, which runs in a browser. A paid tier adds 3D and VR views. SimpleDraw is made by Lexi Creative, which also publishes Open Floor Plan.',
    carries: 'Walls and how they join, doors, windows, furniture, fixtures and appliances (kitchen units included), stairs and text. Into SimpleDraw, rooms, worktops and levels come across too, with levels laid out side by side.',
    intoOfp: [
      'Plain lines, curves and shapes, compass roses and scale bars, electrical symbols, images, and free-standing measurements are not converted yet. They are kept in the Open Floor Plan file, so converting it back to SimpleDraw brings them back, but other editors do not get them. The report lists each one.',
    ],
    fromOfp: [
      'The same kinds of element are not converted yet: shapes, curves, areas, compass roses, scale bars, images and free-standing measurements. The rest of the plan converts, and the report lists each one left out.',
    ],
    notes: [],
  },
  {
    format: 'sweethome3d',
    name: 'Sweet Home 3D',
    url: 'https://www.sweethome3d.com/',
    about: 'A free, open-source interior design editor: draw the plan of a home, furnish it, and see it in 3D. It runs on Windows, macOS, Linux, iOS and Android, and online in a browser.',
    carries: 'Walls, doors, windows, rooms, furniture, stairs, levels, text and measurements.',
    intoOfp: [
      'Round walls become chains of short straight walls, and a sloped wall takes its higher height.',
      '3D models, textures, cameras and background images are left out.',
      'Furniture groups are split into their pieces, each tagged with the group’s name.',
      'What each piece of furniture is, and what each room is for, are worked out from its name, in English.',
    ],
    fromOfp: [
      'Furniture, doors and windows become the closest pieces from Sweet Home 3D’s own catalog, sized to match.',
      'Floor and wall materials are left out. Wall and floor colors come across.',
      'Some kinds of window and door opening have no match, and come across without their opening.',
      'A staircase becomes a single block, or Sweet Home 3D’s straight staircase where it is one straight run.',
      'Images, scale bars and tags are left out.',
      'Doors show closed in 3D, as Sweet Home 3D’s catalog doors are.',
    ],
    notes: [],
  },
]);
