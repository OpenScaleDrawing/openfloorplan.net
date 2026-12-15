// What belongs in the sitemap: published, indexable pages only. Superseded
// versions, conformance cases, the 404 page and unpublished pages stay out.
import { unpublishedPaths } from './pages.mjs';
import { latest } from './published.mjs';

/** @param {string} url an absolute page URL */
export function belongsInSitemap(url) {
  const path = new URL(url).pathname;
  if (path.startsWith('/conformance/')) return false;
  if (path === '/404/' || path === '/404.html') return false;
  if (unpublishedPaths().includes(path)) return false;
  const m = path.match(/^\/(spec|examples)\/([^/]+)\/$/);
  if (m && m[2] !== latest()) return false;
  return true;
}
