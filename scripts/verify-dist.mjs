// Assertions on the built site. Prints every assertion with pass or fail,
// counts them, and fails if any failed or if fewer ran than expected. The
// expected count is worked out from versions.json, the page list and the
// build mode, never from what happens to be in the output, so a missing page
// or version shows up as a shortfall rather than as fewer checks.
import { unzipSync } from 'fflate';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, posix, relative, sep } from 'node:path';
import { outDir, rawDir, toolsDir, versionsFile } from '../src/data/paths.mjs';
import { buildMode } from '../src/data/mode.mjs';
import { builtPages, pages as pageList, unpublishedPaths } from '../src/data/pages.mjs';
import { site, schemaUrl } from '../src/site.mjs';
import { readVersions, servedPath } from './lib/versions.mjs';
import { checkToolPages, expectedToolChecks, toolRedirects } from './lib/verify-tools.mjs';

let ran = 0;
let failed = 0;
let expected = 0;
function check(ok, label) {
  ran++;
  if (!ok) failed++;
  console.log(`${ok ? 'pass' : 'FAIL'}  ${label}`);
}
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const read = (p) => readFileSync(join(outDir, p));
const text = (p) => (exists(p) ? read(p).toString() : '');
const exists = (p) => existsSync(join(outDir, p));

let versions;
try {
  versions = readVersions(versionsFile);
} catch (e) {
  console.error(`verify-dist: FAIL: ${e.message}`);
  process.exit(1);
}
const latest = versions.at(-1).version;
const mode = buildMode(process.env);
const production = mode === 'production';
console.log(`verify-dist: ${mode} build, latest version ${latest}`);

// ---- Raw files: every recorded file except the spec is served byte for byte.
for (const v of versions) {
  for (const [repoPath, hash] of Object.entries(v.files)) {
    const served = servedPath(v.version, repoPath);
    if (!served) continue;
    expected++;
    check(exists(served) && sha(read(served)) === hash, `${v.version}: ${served} is the stored blob`);
  }
}

// ---- Edge files.
// No two Access-Control-Allow-Origin rules may match one path, or Cloudflare
// joins them into "*, *".
expected += 4;
const headers = text('_headers');
const rules = headers.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
  .map((b) => ({ pattern: b.split('\n')[0].trim(), body: b }));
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
const redirectLines = text('_redirects').split('\n').map((l) => l.trim()).filter(Boolean);
const viewerBuilt = builtPages().some((p) => p.slug === 'viewer');
const wantRedirects = [...['/spec', '/spec/', '/spec/latest', '/spec/latest/'].map((s) => `${s} /spec/${latest}/ 302`), ...toolRedirects(viewerBuilt)];
check(
  wantRedirects.every((l) => redirectLines.includes(l)) && redirectLines.length === wantRedirects.length,
  `_redirects sends /spec and /spec/latest to /spec/${latest}/ (302)${viewerBuilt ? ', /validator to /viewer/ (301)' : ''} and nothing else`,
);
const redirectSources = new Set(redirectLines.map((l) => l.split(/\s+/)[0]));
const robots = text('robots.txt');
check(
  /^Sitemap: https:\/\/openfloorplan\.net\/sitemap-index\.xml$/m.test(robots) && exists('sitemap-index.xml'),
  'robots.txt names the sitemap, which exists',
);

// ---- The pages this build must contain.
function htmlFiles(dir = outDir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? htmlFiles(p) : n.endsWith('.html') ? [relative(outDir, p).split(sep).join('/')] : [];
  });
}
const html = htmlFiles();
const wantPages = [
  'index.html', '404.html', 'privacy/index.html',
  ...versions.flatMap((v) => [`spec/${v.version}/index.html`, `examples/${v.version}/index.html`, `conformance/${v.version}/index.html`]),
  ...pageList.filter((p) => p.published || !production).map((p) => `${p.slug}/index.html`),
];
expected += wantPages.length;
for (const p of wantPages) check(html.includes(p), `page ${p} exists`);

// ---- Unpublished pages: absent and unlinked in production, present in previews.
const unpublished = unpublishedPaths();
const hrefsOf = (p) => [...text(p).matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
const normalise = (href) => {
  const path = href.startsWith(site.origin) ? href.slice(site.origin.length) || '/' : href;
  return path.split('#')[0].split('?')[0];
};
const llms = text('llms.txt');
if (production) {
  expected += 2;
  check(!unpublished.some((u) => exists(`${u.slice(1)}index.html`)), `no unpublished page is built (${unpublished.join(' ') || 'none'})`);
  const linked = html.flatMap((p) => hrefsOf(p).map(normalise)).filter((h) => unpublished.includes(h));
  const inLlms = [...llms.matchAll(/https:\/\/openfloorplan\.net(\/[^)\s]*)/g)].map((m) => m[1]).filter((h) => unpublished.includes(h));
  check(!linked.length && !inLlms.length, `no page or llms.txt links an unpublished page${linked.length + inLlms.length ? ` (found: ${[...linked, ...inLlms].join(', ')})` : ''}`);
}

// ---- Every page: title, description, canonical (except 404), footer, links.
function resolves(href, pagePath) {
  if (href.startsWith('#')) return true; // same page; the build's anchor check covers these
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) && !href.startsWith(site.origin)) return true; // external
  if (href.startsWith('//')) return true; // external, protocol-relative
  const path = normalise(href);
  const base = '/' + posix.dirname(pagePath) + '/';
  const abs = posix.normalize(path.startsWith('/') ? path : posix.join(base, path));
  if (redirectSources.has(abs)) return true;
  const rel = abs.replace(/^\/+/, '');
  if (rel === '') return exists('index.html');
  const full = join(outDir, rel);
  if (existsSync(full) && statSync(full).isFile()) return true;
  return exists(posix.join(rel, 'index.html'));
}

for (const p of html) {
  const page = text(p);
  const is404 = p === '404.html';
  expected += 5;
  check(
    page.includes('<link rel="icon" href="/favicon.svg"') &&
      /<meta property="og:title" content="[^"]+"/.test(page) &&
      /<meta property="og:description" content="[^"]+"/.test(page) &&
      (is404 || page.includes('<meta property="og:url" content="' + site.origin + '/')),
    `${p}: favicon and social meta tags`,
  );
  check(/<title>[^<]+<\/title>/.test(page) && /<meta name="description" content="[^"]+"/.test(page), `${p}: title and description`);
  const canon = page.match(/<link rel="canonical" href="([^"]+)"/);
  if (is404) check(!canon && /<meta name="robots" content="noindex"/.test(page), `${p}: no canonical, noindex`);
  else check(!!canon && canon[1].startsWith(site.origin + '/'), `${p}: canonical under ${site.origin}/`);
  check(
    page.includes('href="/privacy/"') && page.includes(`mailto:${site.contactEmail}`),
    `${p}: footer links to /privacy/ and shows ${site.contactEmail}`,
  );
  const hrefs = hrefsOf(p).filter((h) => !h.startsWith('/_astro/'));
  const broken = hrefs.filter((h) => !resolves(h, p));
  check(!broken.length, `${p}: all ${hrefs.length} links resolve${broken.length ? ` (broken: ${broken.join(', ')})` : ''}`);
}

// ---- Spec pages and indexes, per version.
const ATTRIBUTION = /© Lexi Creative Ltd\. Licensed under\s*<a href="https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/">CC BY 4\.0<\/a>/;
const NOINDEX = '<meta name="robots" content="noindex">';
const sitemap = readdirSync(outDir).filter((n) => /^sitemap-\d+\.xml$/.test(n)).map((n) => text(n)).join('');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);

for (const v of versions) {
  const current = v.version === latest;
  const spec = text(`spec/${v.version}/index.html`);
  const ex = text(`examples/${v.version}/index.html`);
  const conf = text(`conformance/${v.version}/index.html`);
  expected += 6;
  check(
    current ? !spec.includes(NOINDEX) && !spec.includes('Superseded by') : spec.includes(NOINDEX) && spec.includes(`Superseded by <a href="/spec/${latest}/">`),
    `spec ${v.version}: ${current ? 'latest, indexable, no notice' : 'superseded notice and noindex'}`,
  );
  check(!v.anchor || spec.includes(`id="${v.anchor}"`), `spec ${v.version}: has anchor ${v.anchor ?? '(none recorded)'}`);
  check(
    current ? !ex.includes(NOINDEX) && locs.includes(`/examples/${v.version}/`) : ex.includes(NOINDEX) && !locs.includes(`/examples/${v.version}/`),
    `examples ${v.version}: ${current ? 'indexable and in the sitemap' : 'noindex and not in the sitemap'}`,
  );
  check(conf.includes(NOINDEX), `conformance ${v.version}: noindex`);
  check([spec, ex, conf].every((h) => ATTRIBUTION.test(h)), `${v.version}: spec and both indexes carry the attribution`);

  // Each index lists every placed file; a README's first heading is rendered.
  const listed = ['examples', 'conformance'].every((kind) => {
    const dir = join(rawDir, kind, v.version);
    const index = kind === 'examples' ? ex : conf;
    if (!existsSync(dir)) return false;
    const names = readdirSync(dir);
    if (!names.length || !names.every((n) => index.includes(`href="/${kind}/${v.version}/${n}"`))) return false;
    if (!names.includes('README.md')) return true;
    const heading = readFileSync(join(dir, 'README.md'), 'utf8').match(/^#\s+(.+)$/m)?.[1];
    return !heading || index.includes(`>${heading}</h1>`);
  });
  check(listed, `${v.version}: examples and conformance indexes list every file and show the README heading`);
}

// ---- llms.txt and the sitemap.
expected += 4;
check(exists('favicon.svg'), 'favicon.svg exists');
check(
  [`${site.origin}/spec/${latest}/`, schemaUrl(latest), `${site.origin}/examples/${latest}/`].every((u) => llms.includes(u)),
  'llms.txt names the latest spec, schema and examples',
);
const wantLocs = ['/', '/privacy/', `/spec/${latest}/`, `/examples/${latest}/`,
  ...pageList.filter((p) => p.published).map((p) => `/${p.slug}/`)];
const missingLocs = wantLocs.filter((l) => !locs.includes(l));
check(!missingLocs.length, `sitemap lists ${wantLocs.join(' ')}${missingLocs.length ? ` (missing: ${missingLocs.join(', ')})` : ''}`);
const badLocs = locs.filter(
  (l) => l.startsWith('/conformance/') || unpublished.includes(l) || (/^\/(spec|examples)\/[^/]+\/$/.test(l) && !l.includes(`/${latest}/`)) || l === '/404/',
);
check(!badLocs.length, `sitemap has no conformance, superseded, 404 or unpublished page${badLocs.length ? ` (found: ${badLocs.join(', ')})` : ''}`);

// ---- Analytics and the schema address.
// Until the counter is pinned (site.goatcounterScript), production pages use
// GoatCounter's own tag; once it is, every production page uses the pinned
// copy and none the tag, and the copy in dist is the checked one.
expected += 2;
const pinned = site.goatcounterScript;
const withGc = html.filter((p) => text(p).includes('gc.zgo.at/count.js'));
const wantGc = production && !!site.goatcounterCode;
console.log(`verify-dist: GoatCounter expected ${wantGc ? 'on every page' : 'nowhere'} (${mode}, code ${site.goatcounterCode ? 'set' : 'not set'}, ${pinned ? `pinned copy ${pinned.path}` : 'no pinned copy'})`);
if (pinned) {
  const withPinned = html.filter((p) => text(p).includes(`src="${pinned.path}"`));
  check(wantGc ? withPinned.length === html.length && withGc.length === 0 : withPinned.length === 0 && withGc.length === 0, `pinned counter on ${withPinned.length} of ${html.length} pages, GoatCounter's tag on ${withGc.length}`);
  expected += 1;
  check(!wantGc || (exists(pinned.path.slice(1)) && sha(read(pinned.path.slice(1))) === pinned.sha256), `${pinned.path} is the checked copy`);
} else {
  check(wantGc ? withGc.length === html.length : withGc.length === 0, `GoatCounter on ${withGc.length} of ${html.length} pages`);
}
check(!html.some((p) => text(p).includes('/schema/latest')), 'no page links /schema/latest');

// ---- The menu: every link has text (an entry with no nav must not become an empty link).
expected += 1;
const emptyMenuLinks = html.filter((p) => {
  const menu = text(p).match(/<nav[^>]*class="site-menu"[\s\S]*?<\/nav>/)?.[0] ?? '';
  return !menu || [...menu.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].some((m) => !m[1].replace(/<[^>]*>/g, '').trim());
});
check(!emptyMenuLinks.length, `every page has a menu whose links all have text${emptyMenuLinks.length ? ` (not: ${emptyMenuLinks.join(', ')})` : ''}`);

// ---- The Examples page: its downloads are built and linked, and, published,
// it carries no placeholder (its report reuses the Converters page's words).
if (builtPages().some((p) => p.slug === 'examples')) {
  expected += 2;
  const page = text('examples/index.html');
  const downloads = [...page.matchAll(/href="(\/examples\/downloads\/[^"]+)"/g)].map((m) => m[1]);
  const files = exists('examples/downloads') ? readdirSync(join(outDir, 'examples', 'downloads')) : [];
  check(
    downloads.length > 0 && downloads.length === files.length && downloads.every((d) => files.includes(d.split('/').pop())),
    `examples: ${files.length} downloads built, ${downloads.length} linked, each to a built file`,
  );
  check(!production || !page.includes('[['), 'examples: no placeholder left (production)');
  expected += 1;
  const zipName = files.find((f) => f.endsWith('.zip'));
  const inZip = zipName ? Object.keys(unzipSync(read(join('examples', 'downloads', zipName)))).map((n) => n.split('/').pop()) : [];
  const others = files.filter((f) => f !== zipName);
  check(
    !!zipName && inZip.includes('README.txt') && others.length > 0 && others.every((f) => inZip.includes(f)) && inZip.length === others.length + 1,
    `examples: the zip holds a README and all ${others.length} other downloads (${inZip.length} entries)`,
  );
}

// ---- The tool pages (scripts/lib/verify-tools.mjs).
const built = builtPages();
const published = built.filter((p) => p.tool && p.published);
console.log(`verify-dist: tool pages published: ${published.map((p) => p.slug).join(', ') || 'none'}; counter copy: ${pinned ? 'set' : 'unset'}`);
expected += expectedToolChecks({ mode, pages: built });
const appDir = join(outDir, 'app');
const listApp = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? listApp(p) : [relative(outDir, p).split(sep).join('/')];
});
const manifestFile = join(toolsDir, 'app', 'manifest.json');
const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : null;
const copyText = (name) => readFileSync(join('src', 'app', 'copy', `${name}.ts`), 'utf8');
for (const r of checkToolPages({
  mode,
  pages: built,
  html: (p) => text(p),
  headers,
  site,
  copy: { common: copyText('common'), converter: copyText('converter'), viewer: copyText('viewer'), static: copyText('static') },
  appFiles: existsSync(appDir) ? listApp(appDir) : null,
  manifestOutputs: manifest ? manifest.outputs.map((o) => o.path) : null,
  privacy: text('privacy/index.html'),
})) check(r.ok, r.label);

console.log(`verify-dist: ${ran} assertions, ${failed} failed, ${expected} expected`);
if (failed || ran < expected) {
  if (ran < expected) console.error(`verify-dist: FAIL: only ${ran} of ${expected} expected assertions ran`);
  process.exit(1);
}
