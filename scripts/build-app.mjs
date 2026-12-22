// Build the in-browser app from src/app and the staged converter sources
// (fetch-converters): the two page scripts and the worker, ESM with a chunk
// per format, into <toolsDir>/app/app/; and a single-file test bundle of the
// engine into <toolsDir>/app-test/pipeline.mjs. Fails on a build error, on any
// network or storage token in any input, on an input set that did not include
// every component, on more or fewer than one copy of OFP's checks, schema or
// ajv, on an output it cannot classify, and on a budget breach.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { toolsDir } from '../src/data/paths.mjs';
import {
  BUDGETS, BuildAppError, classifyOutputs, hashExtras, inputCounts, inputHash, npmPackages, scanInputs, stagingPlugin,
} from './lib/app-build.mjs';

const siteRoot = process.cwd();
const appDir = resolve(siteRoot, 'src', 'app');
const staging = join(toolsDir, 'converters');
const outRoot = join(toolsDir, 'app');
const outDir = join(outRoot, 'app');
const testDir = join(toolsDir, 'app-test');

function fail(msg) {
  console.error(`build-app: FAIL: ${msg}`);
  process.exit(1);
}

const rel = (p) => relative(siteRoot, resolve(siteRoot, p)).split(sep).join('/');

async function run() {
  rmSync(outRoot, { recursive: true, force: true });
  rmSync(testDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  mkdirSync(testDir, { recursive: true });
  const plugins = [stagingPlugin(staging, siteRoot)];
  const common = { bundle: true, format: 'esm', metafile: true, logLevel: 'silent', plugins, absWorkingDir: siteRoot, legalComments: 'none' };
  let app, test;
  try {
    app = await build({
      ...common,
      entryPoints: ['converter-page.ts', 'viewer-page.ts', 'worker.ts'].map((e) => join(appDir, e)),
      outdir: outDir,
      splitting: true,
      minify: true,
      platform: 'browser',
      target: 'es2022',
      entryNames: '[name]',
      chunkNames: 'chunks/[name]-[hash]',
    });
    test = await build({
      ...common,
      entryPoints: [join(appDir, 'engine', 'test-entry.ts')],
      outfile: join(testDir, 'pipeline.mjs'),
      platform: 'neutral',
      mainFields: ['module', 'main'],
    });
  } catch (e) {
    fail(`esbuild: ${(e.errors ?? []).map((x) => x.text).join('; ') || e.message}`);
  }

  // A metafile key can carry its import attributes (`… with { type: 'json' }`).
  const files = (meta) => Object.keys(meta.inputs).map((p) => resolve(siteRoot, p.replace(/ with \{.*\}$/, '')));
  const inputs = [...new Set([...files(app.metafile), ...files(test.metafile)])];

  // Exactly one copy of OFP's checks, its schema and ajv's core. Counted over
  // the metafile's own keys, before import attributes are stripped: esbuild
  // bundles one file imported with and without attributes as two modules.
  const appKeys = Object.keys(app.metafile.inputs);
  for (const [what, re] of [['checks-core.mjs', /checks-core\.mjs( with \{.*\})?$/], ['the 0.0.1 schema', /openfloorplan-0\.0\.1\.schema\.json( with \{.*\})?$/], ['ajv/dist/core.js', /node_modules[\\/]ajv[\\/]dist[\\/]core\.js( with \{.*\})?$/]]) {
    const n = appKeys.filter((p) => re.test(p)).length;
    if (n !== 1) fail(`the app bundles ${n} copies of ${what}; it must bundle exactly one`);
  }

  // Did-not-run guard, then the scans over every input.
  const counts = inputCounts(inputs, staging, appDir);
  console.log(`build-app: inputs scanned: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}, npm ${npmPackages(inputs).length} packages`);
  for (const [k, v] of Object.entries(counts)) if (v === 0) fail(`no input from ${k}: the scan would not have run over it`);
  const hits = scanInputs(inputs.map((p) => ({ path: rel(p), text: readFileSync(p, 'utf8') })));
  if (hits.length) fail(`network or storage tokens in the app's inputs:\n  ${hits.join('\n  ')}`);

  // Outputs, roles and budgets.
  const roles = classifyOutputs(app.metafile, outRoot, appDir);
  const outputs = Object.entries(roles).map(([path, role]) => ({ path, role, gzip: gzipSync(readFileSync(join(outRoot, path))).length }));
  const unclassified = outputs.filter((o) => o.role === 'unclassified');
  if (unclassified.length) fail(`unclassified outputs: ${unclassified.map((o) => o.path).join(', ')}`);
  for (const e of ['app/converter-page.js', 'app/viewer-page.js', 'app/worker.js']) if (!roles[e]) fail(`no output for ${e}`);
  const breaches = outputs.filter((o) => o.gzip > BUDGETS[o.role]).map((o) => `${o.path} (${o.role}) ${o.gzip} > ${BUDGETS[o.role]}`);
  const total = outputs.reduce((n, o) => n + o.gzip, 0);
  if (total > BUDGETS.total) breaches.push(`total ${total} > ${BUDGETS.total}`);
  if (breaches.length) fail(`over budget (gzip bytes):\n  ${breaches.join('\n  ')}`);

  const recorded = inputs.map(rel).sort();
  const extra = hashExtras(siteRoot, toolsDir);
  const manifest = {
    entries: { converter: '/app/converter-page.js', viewer: '/app/viewer-page.js', worker: '/app/worker.js' },
    outputs,
    totalGzip: total,
    npmPackages: npmPackages(inputs),
    inputs: recorded,
    inputHash: inputHash(siteRoot, recorded, extra),
  };
  writeFileSync(join(outRoot, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  for (const o of outputs) console.log(`build-app: ${o.path} ${o.role} ${(o.gzip / 1000).toFixed(1)} kB gzip`);
  console.log(`build-app: ${outputs.length} outputs, ${(total / 1000).toFixed(1)} kB gzip in all; test bundle ${relative(siteRoot, join(testDir, 'pipeline.mjs'))}`);
}

run().catch((e) => {
  if (e instanceof BuildAppError) fail(e.message);
  throw e;
});
