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
 *   format: 'gridsnap' | 'opencalque' | 'simpledraw' | 'sweethome3d',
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
    format: 'gridsnap',
    name: 'Gridsnap',
    url: 'https://gridsnap.app/',
    about: 'A free floor plan editor that runs in a browser: draw a plan to exact measurements, furnish it, see it in 3D and walk through it. A paid tier adds AI images and textured 3D models.',
    carries: 'Walls, doors, windows, rooms, stairs, railings, furniture, kitchens, levels, text and measurements.',
    intoOfp: [
      'A curved wall becomes one straight wall between its ends (Open Floor Plan 0.0.1 has no curved walls).',
      'Roofs, ceilings, terraces and floor slabs you drew yourself won’t show in other editors, but they come back if the plan returns to Gridsnap (Open Floor Plan 0.0.1 has no roofs or ceilings, and our converter doesn’t translate the rest yet).',
      'Most materials and finishes won’t show in other editors, and don’t come back to Gridsnap either (our converter doesn’t translate them yet).',
      'A hob set into a worktop becomes a whole cooker, with a gap in the worktop. Appliances built into an island are left off the plan (our converter doesn’t carry them yet).',
      'A spiral staircase becomes a square one, made of winders (Open Floor Plan 0.0.1 has no spirals). Mirrored spirals, and ones that stop partway through a quarter turn, are left out (our converter doesn’t carry them yet).',
      'A railing that follows the edge of a floor or staircase is left out for other editors (our converter doesn’t work out where it runs yet).',
      'Some large windows become fixed ones: those with a pane more than 1.2 m wide, or that start at the floor, where the file doesn’t say how they open (our converter guesses that a pane like that doesn’t swing open).',
      'An image you traced over is left out. If your project has your own images in it, Gridsnap saves it as a .gridsnap file, which can’t be converted at all (our converter doesn’t handle either yet).',
    ],
    fromOfp: [
      'Colors, materials and finishes are left out (our converter doesn’t carry them yet).',
      'Sash, top-hung and tilt-and-turn windows become casements (Gridsnap’s windows are casement, sliding or fixed).',
      'Railings are drawn in Gridsnap’s own pattern (it has no setting for the gap between posts). A railing with a gate in it becomes a solid wall (Gridsnap’s railings take no gates).',
      'A worktop comes across as part of the units under it. One with nothing under it is left out, and an unusual shape or an overhang at the end of a run is lost (in Gridsnap, a worktop belongs to its unit). An island’s seating overhang is up to 350 mm, whatever the plan says.',
      'A sink, hob or dishwasher in a run of cabinets becomes a whole unit, as deep as the run. A hob in an island stands on top of it (Gridsnap’s islands hold no hob).',
      'Straight staircases convert, and so do L-shaped ones, U-shaped ones that turn right, and ones made only of winders that turn right, which become spirals. Any other shape is left out, such as a U that turns left, a straight staircase with a landing partway, or turns other than 90° (our converter doesn’t write them yet).',
      'Furniture with no match becomes the nearest thing Gridsnap has, so a radiator becomes a towel rail. Where nothing is near, it is left out.',
      'Lines dividing one room from another are left out, but the rooms either side keep their shapes. A room that isn’t closed in becomes just its name. Drawn lines and shapes, gardens and other outdoor areas, images, compass roses, scale bars and tags are left out too.',
      'Levels are stacked one above another. If the plan sets them out side by side, that layout is dropped.',
    ],
    notes: [
      'To get a file to convert, choose Save project file from Gridsnap’s Project menu. It gives you a .gridsnap.json file.',
      'Conversion happens on this site, with our converter, not in Gridsnap. Gridsnap itself doesn’t open or save Open Floor Plan files.',
    ],
  },
  {
    format: 'opencalque',
    name: 'OpenCalque',
    url: 'https://opencalque.com/',
    about: 'A free, open-source 2D architectural editor that also draws 3D views from the plan. It runs in a browser, or installed on Windows, macOS and Linux.',
    carries: 'Walls, doors, windows, rooms, stairs, railings, furniture, kitchens and levels.',
    intoOfp: [
      'Curved walls become chains of short straight walls (Open Floor Plan 0.0.1 has no curved walls).',
      'A railing made of solid panels becomes a low wall (railings in Open Floor Plan 0.0.1 are the kind you can see through). Glass railings and railings on posts stay railings.',
      'Sheet layouts and title blocks, cameras, elevations and schedules are left out (Open Floor Plan 0.0.1 has no place for them).',
      'Each element keeps the name of its layer. A wall keeps the color of its material, but colors set directly on a wall, door, window, staircase or worktop are left out. So are the order of the layers, which ones are hidden, line widths and dashes (our converter doesn’t carry them yet).',
      'A component (a reusable drawing placed in the plan) becomes a plain block with its name, as big as the shapes, lines and furniture in it (Open Floor Plan 0.0.1 has no reusable drawings). One made only of walls or text is left out.',
      'All the levels on a page convert. If a drawing has several pages, only the first page with anything on it converts, and the report names the others (an Open Floor Plan file holds one plan).',
      'A kitchen unit with something built in, such as a sink, hob, oven or dishwasher, becomes a plain cabinet (our converter doesn’t carry the built-in part yet).',
      'Doors and windows in a curved wall, or in no wall, are missing from the plan (in Open Floor Plan they have to be in a wall, and our converter can’t place one in a curve yet).',
      'Images are left out (our converter doesn’t carry them yet).',
    ],
    fromOfp: [
      'Dining chairs along a table’s long sides are drawn as part of OpenCalque’s table, evenly spaced and with the same number on each side. Chairs at the ends stay separate. A table with no chairs gets some (OpenCalque can’t draw a table without them).',
      'Glazed swinging doors become full-height glass windows (OpenCalque glazes only sliding doors). They come back as glazed doors.',
      'Sash and top-hung windows are drawn as fixed windows (OpenCalque has neither).',
      'Railings are glass, or metal posts with upright bars, whatever they are made of in the plan (OpenCalque’s two kinds). A railing with a gate in it stays a solid wall (OpenCalque’s railings take no gates).',
      'A staircase stays one staircase only if it is a single straight flight, an L with a square landing, or a U with two equal flights (the first can be one step longer), all one width. Any other becomes separate straight flights, each at its height, with a slab for each straight or square landing, except on an upper floor, whose own floor would be cut. Winders and other landings are left out.',
      'An L-shaped worktop becomes separate rectangles side by side. A worktop with an angled edge is drawn as an outline, on the plan only (OpenCalque’s worktops are rectangles).',
      'Furniture, worktops, staircases, doors and windows lose their colors and materials.',
      'A wall with a different finish on each side gets the one you see from indoors, so a brick wall plastered inside is drawn as plaster (OpenCalque gives a wall one material). Between two rooms with different finishes, it gets what the wall is made of, if the plan says.',
      'Rugs, coffee tables and plants are drawn as labelled rectangles, on the plan only (OpenCalque has no such objects). Images are left out.',
      'Each level becomes a level in OpenCalque, and you can switch between them. If the plan sets its levels out side by side, that layout is dropped (OpenCalque keeps every level in the same place on the page).',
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
    carries: 'Every kind of element in a SimpleDraw drawing, to Open Floor Plan and back: walls, doors, windows, furniture and kitchens, stairs, text, lines and shapes, compass roses, scale bars, electrical symbols, images and measurements. Into SimpleDraw, rooms and areas come across too, and levels, laid out side by side.',
    intoOfp: [
      'What Open Floor Plan has no place for is kept in the file as SimpleDraw extension data, so converting back restores it. The report lists it where other editors would show it differently.',
    ],
    fromOfp: [
      'Winders become straight steps, turns other than 90° become flat landings, and a flight of one step is left out (SimpleDraw has only straight staircases, so each landing is drawn as one flat step).',
      'Every wall is the same height (SimpleDraw has no height per wall).',
      'Railings are drawn on the plan only (SimpleDraw has no railings in 3D). A railing with a gate in it becomes a solid wall (SimpleDraw puts doors only in walls).',
      'Windows that open are drawn fixed. Floor colors, the colors of wall faces, and materials are left out.',
      'Images are left out, unless they came from SimpleDraw (it shows only images kept in its own image store).',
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
      'Round walls become chains of short straight walls (Open Floor Plan 0.0.1 has no curved walls).',
      'A wall with a sloping top becomes level, at the height of its higher end (in Open Floor Plan 0.0.1 a wall has one height).',
      'Rooms come across without a room type (Sweet Home 3D has no room types). They keep their names.',
      'We work out what a piece of furniture is from its catalog ID, not from its name, which anyone can change. If the ID doesn’t say, as with newer catalog pieces and ones from other libraries, the piece becomes a plain block of the same size, with its name.',
      '3D models, textures and cameras are left out (Open Floor Plan 0.0.1 has no place for them).',
      'A background image is left out (our converter doesn’t carry it yet).',
      'A furniture group is split into its pieces, each tagged with the group’s name (Open Floor Plan groups things by tag).',
      'A staircase becomes a plain block of the same size, with its hole in the floor above where possible. Its steps and turns are lost (Sweet Home 3D keeps them only in the staircase’s 3D model, which we can’t turn back into flights).',
    ],
    fromOfp: [
      'Furniture, doors and windows become the closest pieces from Sweet Home 3D’s built-in catalog, sized to match. Rugs, mirrors, wall shelves, filing cabinets and wall-mounted TVs have no match there, and become plain blocks.',
      'Each flight of stairs becomes Sweet Home 3D’s straight staircase, with a plain block for each landing or winder. Each flight shows 12 steps, whatever the plan says (Sweet Home 3D’s staircase has 12).',
      'Swinging doors open as far as the plan says. Sliding doors and windows come across closed.',
      'Some kinds of window and door opening, such as top-hung, have no match, and come across without their opening.',
      'Railings become Sweet Home 3D’s catalog railing, whatever they are made of.',
      'Floors, walls and furniture keep their colors, but not their materials, such as wood or tile. Railings lose their colors too.',
      'Worktops become plain rectangular blocks, in the worktop’s color. An L-shaped or U-shaped worktop is split into rectangles, so it keeps its shape. One with an angled or cut-off corner becomes a single block that fills the rectangle around it, so it can look bigger than it should (our converter doesn’t make other shapes yet). A hole in a worktop is filled in, unless there is a sink in it.',
      'Images, scale bars and tags are left out, and so is a hole in a floor, unless the plan links it to a staircase.',
    ],
    notes: [],
  },
]);
