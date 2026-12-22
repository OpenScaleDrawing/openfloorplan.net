// The audience pages. A page with `published: false` is built only in
// previews: in production it is not built, not in the nav, not in the
// sitemap and not in llms.txt. Flipping it to true is the last commit of the
// page's copy PR, after Diarmid approves the words.
import { isProduction } from './mode.mjs';

/**
 * @typedef {{ slug: string, nav?: string, title: string, description: string, published: boolean, tool?: 'converter' | 'viewer' }} Page
 * @type {Page[]}
 */
export const pages = [
  { slug: 'software', nav: 'Software', title: 'For software creators', description: 'Placeholder.', published: false },
  { slug: 'converters', nav: 'Converters', title: 'Converters', description: 'Placeholder.', published: false,
    tool: 'converter' },
  { slug: 'editors', nav: 'Editors', title: 'Floor plan editors', description: 'The floor plan editors Open Floor Plan converts to and from: OpenCalque, SimpleDraw and Sweet Home 3D. What converts, and what is lost each way.', published: false },
  { slug: 'viewer', title: 'Viewer', description: 'Placeholder.', published: false,
    tool: 'viewer' },
  { slug: 'designers', nav: 'Designers', title: 'For designers', description: 'Placeholder.', published: false },
  { slug: 'docs', nav: 'Docs', title: 'For implementers', description: 'Placeholder.', published: false },
  { slug: 'partners', nav: 'Partners', title: 'Partners', description: 'Placeholder.', published: false },
  { slug: 'faq', nav: 'FAQ', title: 'Frequently asked questions', description: 'Placeholder.', published: false },
];

/** Routes that already exist as folders or files; a page slug must not take one. */
export const reservedSlugs = [
  'spec', 'privacy', 'schema', 'examples', 'conformance', '404', 'llms.txt', 'robots.txt',
  'validator', 'app', 'vendor',
];

/** Pages this build includes. */
export const builtPages = () => pages.filter((p) => p.published || !isProduction());

/** Paths of pages left out of production, for checks and the sitemap filter. */
export const unpublishedPaths = () => pages.filter((p) => !p.published).map((p) => `/${p.slug}/`);
