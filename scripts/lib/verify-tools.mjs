// The tool pages' edge rules and output checks, as pure functions, so their
// production shape is tested without a production build (tests/verify-tools).
// write-edge-files writes what toolHeaders and toolRedirects return;
// verify-dist asserts it with checkToolPages.
import { createHash } from 'node:crypto';

export const COUNTER_HOST = 'https://openfloorplan.goatcounter.com';

/** The CSP of a tool page; `hashes` are the sha256 sources of its inline scripts. */
export const documentCsp = (hashes) =>
  `default-src 'none'; script-src 'self' 'unsafe-eval'${hashes.map((h) => ` '${h}'`).join('')}; ` +
  `worker-src 'self'; child-src 'self'; connect-src 'self' ${COUNTER_HOST}; ` +
  `img-src 'self' data: ${COUNTER_HOST}; style-src 'self' 'unsafe-inline'; font-src 'self'; ` +
  "base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'";

/** The CSP of the app's files, the worker's among them. The worker never loads the counter. */
export const WORKER_CSP =
  "default-src 'none'; script-src 'self' 'unsafe-eval'; connect-src 'self'; img-src 'none'; " +
  "worker-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'";

/** Cloudflare's stated cap on one _headers line; unverified here, so asserted. */
export const MAX_HEADER_LINE = 2000;

const TOOL_PATHS = { converter: '/converters/*', viewer: '/viewer/*' };

/** The sha256 source of each inline script (a script with no src) in the pages, sorted and unique. */
export function inlineScriptHashes(pages) {
  const out = new Set();
  for (const html of pages) {
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (/\bsrc\s*=/.test(m[1])) continue;
      out.add(`sha256-${createHash('sha256').update(m[2], 'utf8').digest('base64')}`);
    }
  }
  return [...out].sort();
}

/** The _headers blocks for the built tool pages and the app; none when no tool page is built. */
export function toolHeaders(toolPages, hashes) {
  if (!toolPages.length) return '';
  const doc = documentCsp(hashes);
  const blocks = toolPages.map((p) => `${TOOL_PATHS[p.tool]}\n  Content-Security-Policy: ${doc}\n`);
  blocks.push(`/app/*\n  Content-Security-Policy: ${WORKER_CSP}\n`);
  return blocks.join('\n');
}

/** /validator goes to /viewer/ for good, once the viewer is built. */
export const toolRedirects = (viewerBuilt) => (viewerBuilt ? ['/validator /viewer/ 301', '/validator/ /viewer/ 301'] : []);

/** The CSP lines in _headers, by path pattern. */
export function cspLines(headers) {
  const out = {};
  for (const block of headers.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)) {
    const [pattern, ...lines] = block.split('\n');
    for (const l of lines) if (/^\s*Content-Security-Policy:/.test(l)) (out[pattern.trim()] ??= []).push(l);
  }
  return out;
}

const PLACEHOLDER = '[[';

/**
 * The tool-page checks: each returns { ok, label }. The caller decides how
 * many it expects, from the pages and the mode.
 *
 * - mode: 'production' | 'preview'
 * - pages: the page list entries this build includes (builtPages())
 * - html: (path) => the built HTML of a page, '' if absent
 * - headers: the _headers text
 * - site: { goatcounterScript? }
 * - copy: { common, converter, viewer, static } source text of src/app/copy/
 * - appFiles: the files under dist/app, or null if there is none
 * - manifestOutputs: the app manifest's output paths, or null
 * - privacy: the built /privacy/ HTML
 */
export function checkToolPages({ mode, pages, html, headers, site, copy, appFiles, manifestOutputs, privacy }) {
  const results = [];
  const check = (ok, label) => results.push({ ok: !!ok, label });
  const production = mode === 'production';
  const tools = pages.filter((p) => p.tool);
  const published = tools.filter((p) => p.published);
  const built = (slug) => pages.some((p) => p.slug === slug);

  // The counter beside the visitor's file must be the checked copy.
  if (production) check(!published.length || !!site.goatcounterScript, `a published tool page has the pinned counter copy (tool pages published: ${published.map((p) => p.slug).join(', ') || 'none'}; counter copy: ${site.goatcounterScript ? 'set' : 'unset'})`);

  // The app's files: exactly the manifest's outputs when a tool page is built; none otherwise.
  if (tools.length) {
    const want = [...(manifestOutputs ?? [])].sort();
    const got = [...(appFiles ?? [])].sort();
    check(want.length > 0 && JSON.stringify(want) === JSON.stringify(got), `dist/app holds exactly the app's ${want.length} outputs`);
  } else {
    check(appFiles === null, 'no dist/app while no tool page is built');
  }

  // CSP: each whole string, its hash list recomputed from the output, each line within the cap.
  const csp = cspLines(headers);
  if (tools.length) {
    const hashes = inlineScriptHashes(tools.map((p) => html(`${p.slug}/index.html`)));
    const doc = `  Content-Security-Policy: ${documentCsp(hashes)}`;
    for (const p of tools) {
      check(JSON.stringify(csp[TOOL_PATHS[p.tool]]) === JSON.stringify([doc]), `${TOOL_PATHS[p.tool]} has the tool-page CSP, with ${hashes.length} inline-script hashes`);
    }
    check(JSON.stringify(csp['/app/*']) === JSON.stringify([`  Content-Security-Policy: ${WORKER_CSP}`]), '/app/* has the worker CSP');
    const long = Object.values(csp).flat().filter((l) => l.length > MAX_HEADER_LINE);
    check(!long.length, `every CSP line is at most ${MAX_HEADER_LINE} characters (longest ${Math.max(0, ...Object.values(csp).flat().map((l) => l.length))})`);
    // Scripts a tool page loads: the app's, Astro's own, and the pinned counter copy.
    for (const p of tools) {
      const srcs = [...html(`${p.slug}/index.html`).matchAll(/<script\b[^>]*\bsrc="([^"]*)"/g)].map((m) => m[1]);
      const counter = site.goatcounterScript?.path;
      const bad = srcs.filter((s) => !(s.startsWith('/app/') || s.startsWith('/_astro/') || (counter && s === counter)));
      check(srcs.some((s) => s.startsWith('/app/')) && !bad.length, `${p.slug}: scripts only from /app/, /_astro/ or the pinned counter${bad.length ? ` (found: ${bad.join(', ')})` : ''}`);
    }
  } else {
    check(!Object.keys(csp).length, 'no CSP rules while no tool page is built');
  }

  // The privacy paragraph's parts, found by attribute, each present if and only if its page is built.
  const has = (part) => privacy.includes(`data-privacy-part="${part}"`);
  check(has('converters') === built('converters'), `privacy part "converters" ${built('converters') ? 'present' : 'absent'}`);
  check(has('viewer') === built('viewer'), `privacy part "viewer" ${built('viewer') ? 'present' : 'absent'}`);
  check(has('common') === (built('converters') || built('viewer')), 'privacy part "common" present if and only if a tool page is built');

  // Placeholders: in production, none in a published tool page, the privacy parts, or a published page's copy.
  if (production) {
    for (const p of published) check(!html(`${p.slug}/index.html`).includes(PLACEHOLDER), `${p.slug}: no placeholder left`);
    const parts = [...privacy.matchAll(/<([a-z]+)[^>]*data-privacy-part="[^"]*"[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2]).join('');
    check(!parts.includes(PLACEHOLDER), 'privacy parts: no placeholder left');
    const conv = published.some((p) => p.tool === 'converter');
    const view = published.some((p) => p.tool === 'viewer');
    if (conv) check(!copy.converter.includes(PLACEHOLDER), 'src/app/copy/converter.ts: no placeholder left');
    if (view) check(!copy.viewer.includes(PLACEHOLDER), 'src/app/copy/viewer.ts: no placeholder left');
    if (conv || view) check(!copy.common.includes(PLACEHOLDER), 'src/app/copy/common.ts: no placeholder left');
    if (conv || view) check(!copy.static.includes(PLACEHOLDER), 'src/app/copy/static.ts: no placeholder left');
  }
  return results;
}

/** How many checks checkToolPages runs for these inputs, worked out without running them. */
export function expectedToolChecks({ mode, pages }) {
  const production = mode === 'production';
  const tools = pages.filter((p) => p.tool);
  const published = tools.filter((p) => p.published);
  let n = (production ? 1 : 0) + 1 + 3;
  n += tools.length ? tools.length + 2 + tools.length : 1;
  if (production) {
    n += published.length + 1;
    const conv = published.some((p) => p.tool === 'converter');
    const view = published.some((p) => p.tool === 'viewer');
    n += (conv ? 1 : 0) + (view ? 1 : 0) + (conv || view ? 2 : 0);
  }
  return n;
}
