// After `astro build`: copy the staged raw files into the output, and write
// the files Cloudflare reads at the edge.
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { builtPages } from '../src/data/pages.mjs';
import { outDir, rawDir, toolsDir, versionsFile } from '../src/data/paths.mjs';
import { readVersions } from './lib/versions.mjs';
import { inlineScriptHashes, toolHeaders, toolRedirects } from './lib/verify-tools.mjs';

function fail(msg) {
  console.error(`write-edge-files: FAIL: ${msg}`);
  process.exit(1);
}

if (!existsSync(outDir)) fail(`no build output at ${outDir}`);
if (!existsSync(rawDir)) fail(`no staged files at ${rawDir} (run fetch-versions first)`);

// Copy raw files, refusing to overwrite anything Astro wrote.
let copied = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const from = join(dir, name);
    if (statSync(from).isDirectory()) walk(from);
    else {
      const to = join(outDir, relative(rawDir, from));
      if (existsSync(to)) fail(`${relative(outDir, to)} already exists in the build output`);
      cpSync(from, to);
      copied++;
    }
  }
}
walk(rawDir);
if (!copied) fail('no raw files copied');

// Cross-origin reads for every raw file; conformance cases (several invalid
// on purpose) kept out of search indexes. One rule per prefix, none
// overlapping, so no header is ever sent twice.
let headers = `/schema/*
  Access-Control-Allow-Origin: *

/examples/*
  Access-Control-Allow-Origin: *

/conformance/*
  Access-Control-Allow-Origin: *
  X-Robots-Tag: noindex
`;
// The tool pages: the app's files, and a CSP for the pages and one for the
// app. Only when a tool page is built.
const tools = builtPages().filter((p) => p.tool);
let appCopied = 0;
if (tools.length) {
  const app = join(toolsDir, 'app', 'app');
  if (!existsSync(app)) fail(`no built app at ${app} (run build-app first)`);
  if (existsSync(join(outDir, 'app'))) fail('app/ already exists in the build output');
  cpSync(app, join(outDir, 'app'), { recursive: true });
  appCopied = readdirSync(join(outDir, 'app'), { recursive: true }).filter((f) => statSync(join(outDir, 'app', String(f))).isFile()).length;
  const pages = tools.map((p) => readFileSync(join(outDir, p.slug, 'index.html'), 'utf8'));
  headers += `\n${toolHeaders(tools, inlineScriptHashes(pages))}`;
}
writeFileSync(join(outDir, '_headers'), headers);

// "Latest" moves with each release, so these redirects are temporary (302).
// There is deliberately no /schema/latest: a schema is always cited by version.
let latest;
try {
  latest = readVersions(versionsFile).at(-1).version;
} catch (e) {
  fail(e.message);
}
const redirectSources = ['/spec', '/spec/', '/spec/latest', '/spec/latest/'];
const redirects = [...redirectSources.map((s) => `${s} /spec/${latest}/ 302`), ...toolRedirects(builtPages().some((p) => p.slug === 'viewer'))].join('\n') + '\n';
writeFileSync(join(outDir, '_redirects'), redirects);

// Keep the build's own files out of the uploaded site.
writeFileSync(join(outDir, '.assetsignore'), '.check-passed\n.assetsignore\n');

console.log(`write-edge-files: ${copied} raw files copied; ${tools.length ? `${appCopied} app files copied, CSP for ${tools.map((p) => p.slug).join(' and ')}; ` : ''}_headers, _redirects (latest ${latest}) and .assetsignore written`);
