// After `astro build`: copy the staged raw files into the output, and write
// the files Cloudflare reads at the edge.
import { cpSync, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { outDir, rawDir } from '../src/data/paths.mjs';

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
const headers = `/schema/*
  Access-Control-Allow-Origin: *

/examples/*
  Access-Control-Allow-Origin: *

/conformance/*
  Access-Control-Allow-Origin: *
  X-Robots-Tag: noindex
`;
writeFileSync(join(outDir, '_headers'), headers);

// Keep the build's own files out of the uploaded site.
writeFileSync(join(outDir, '.assetsignore'), '.check-passed\n.assetsignore\n');

console.log(`write-edge-files: ${copied} raw files copied; _headers and .assetsignore written`);
