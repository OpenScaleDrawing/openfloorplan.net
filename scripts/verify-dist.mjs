// Assertions on the built site. Prints every assertion with pass or fail,
// counts them, and fails if any failed or if fewer ran than expected. The
// expected count is worked out from versions.json and the page list below,
// never from what happens to be in the output, so a missing page or version
// shows up as a shortfall rather than as fewer checks.
//
// SET is "core" (milestone 1). Milestone 2 adds the "full" set.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, posix, relative, sep } from 'node:path';
import { outDir, versionsFile } from '../src/data/paths.mjs';
import { site } from '../src/site.mjs';
import { readVersions, servedPath } from './lib/versions.mjs';

const SET = 'core';
/** Pages the core set expects, as output files. */
const CORE_PAGES = ['index.html', '404.html'];

let ran = 0;
let failed = 0;
function check(ok, label) {
  ran++;
  if (!ok) failed++;
  console.log(`${ok ? 'pass' : 'FAIL'}  ${label}`);
}
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const read = (p) => readFileSync(join(outDir, p));
const exists = (p) => existsSync(join(outDir, p));

let versions;
try {
  versions = readVersions(versionsFile);
} catch (e) {
  console.error(`verify-dist: FAIL: ${e.message}`);
  process.exit(1);
}

// Raw files: every recorded file except the spec is served raw, byte for byte.
let expected = 0;
for (const v of versions) {
  for (const [repoPath, hash] of Object.entries(v.files)) {
    const served = servedPath(v.version, repoPath);
    if (!served) continue;
    expected++;
    check(exists(served) && sha(read(served)) === hash, `${v.version}: ${served} is the stored blob`);
  }
}

// _headers: expected rules, and no two Access-Control-Allow-Origin rules that
// could match one path (Cloudflare would join them into "*, *").
expected += 2;
const headers = exists('_headers') ? read('_headers').toString() : '';
const blocks = headers.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
const rules = blocks.map((b) => ({ pattern: b.split('\n')[0].trim(), body: b }));
const acao = rules.filter((r) => /Access-Control-Allow-Origin:\s*\*/.test(r.body)).map((r) => r.pattern);
check(
  ['/schema/*', '/examples/*', '/conformance/*'].every((p) => acao.includes(p)) &&
    /\/conformance\/\*[\s\S]*X-Robots-Tag: noindex/.test(headers),
  '_headers has CORS on /schema/*, /examples/*, /conformance/* and noindex on /conformance/*',
);
const prefix = (p) => p.replace(/\*$/, '');
check(
  !acao.some((a, i) => acao.some((b, j) => i !== j && prefix(a).startsWith(prefix(b)))),
  'no two Access-Control-Allow-Origin rules overlap',
);

// robots.txt and 404.
expected += 2;
check(exists('404.html'), '404.html exists');
const robots = exists('robots.txt') ? read('robots.txt').toString() : null;
check(robots !== null && !/^Sitemap:/im.test(robots), 'robots.txt exists, with no Sitemap line yet');

// Every page: title, description, canonical (except 404), and every internal
// link resolves.
function htmlFiles(dir = outDir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? htmlFiles(p) : n.endsWith('.html') ? [relative(outDir, p).split(sep).join('/')] : [];
  });
}
const pages = htmlFiles();
expected += CORE_PAGES.length;
for (const p of CORE_PAGES) check(pages.includes(p), `page ${p} exists`);

function resolves(href, pagePath) {
  if (href.startsWith('#')) return true; // same page; the anchor check covers these
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) && !href.startsWith(site.origin)) return true; // external
  let path = href.startsWith(site.origin) ? href.slice(site.origin.length) || '/' : href;
  path = path.split('#')[0].split('?')[0];
  const base = '/' + posix.dirname(pagePath === 'index.html' ? 'index.html' : pagePath) + '/';
  const abs = posix.normalize(path.startsWith('/') ? path : posix.join(base, path));
  const rel = abs.replace(/^\/+/, '');
  if (rel === '') return exists('index.html');
  const full = join(outDir, rel);
  if (existsSync(full) && statSync(full).isFile()) return true;
  return exists(posix.join(rel, 'index.html'));
}

for (const p of pages) {
  const html = read(p).toString();
  const is404 = p === '404.html';
  expected += 3;
  check(/<title>[^<]+<\/title>/.test(html) && /<meta name="description" content="[^"]+"/.test(html), `${p}: title and description`);
  const canon = html.match(/<link rel="canonical" href="([^"]+)"/);
  if (is404) check(!canon && /<meta name="robots" content="noindex"/.test(html), `${p}: no canonical, noindex`);
  else check(!!canon && canon[1].startsWith(site.origin + '/'), `${p}: canonical under ${site.origin}/`);
  const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]).filter((h) => !h.startsWith('/_astro/'));
  const broken = hrefs.filter((h) => !resolves(h, p));
  check(!broken.length, `${p}: all ${hrefs.length} links resolve${broken.length ? ` (broken: ${broken.join(', ')})` : ''}`);
}

// No analytics before milestone 2.
expected += 1;
check(!pages.some((p) => /goatcounter/i.test(read(p).toString())), 'no GoatCounter tag');

console.log(`verify-dist (${SET}): ${ran} assertions, ${failed} failed, ${expected} expected`);
if (failed || ran < expected) {
  if (ran < expected) console.error(`verify-dist: FAIL: only ${ran} of ${expected} expected assertions ran`);
  process.exit(1);
}
