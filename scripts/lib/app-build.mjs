// Pieces of the app build that tests check on their own: where each `ofp:`
// specifier and each pinned package resolves, the static scans over every
// input, how outputs are classified, and the input hash.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { transformSync, version as esbuildVersion } from 'esbuild';

export class BuildAppError extends Error {}
const fail = (msg) => { throw new BuildAppError(msg); };

/**
 * Specifier prefixes and the staged path each resolves to. A prefix followed
 * by `/` resolves the rest of the specifier inside that path.
 */
export function stagedTargets(staging) {
  const c = (component, ...p) => join(staging, component, ...p);
  return {
    'ofp:checks': c('spec', 'scripts', 'checks-core.mjs'),
    'ofp:schema': c('spec', 'schema', 'openfloorplan-0.0.1.schema.json'),
    'openfloorplan-spec/checks-core': c('spec', 'scripts', 'checks-core.mjs'),
    'openfloorplan-spec/schema': c('spec', 'schema', 'openfloorplan-0.0.1.schema.json'),
    'ofp:renderer': c('renderer', 'packages', 'svg-renderer', 'src', 'index.ts'),
    'ofp:renderer/': c('renderer', 'packages', 'svg-renderer', 'src'),
    '@open-scale-drawing/plan-geometry': c('renderer', 'packages', 'plan-geometry', 'src', 'index.ts'),
    '@open-scale-drawing/plan-symbols': c('renderer', 'packages', 'plan-symbols', 'src', 'index.ts'),
    'ofp:simpledraw': c('simpledraw', 'src', 'index.ts'),
    'ofp:simpledraw/': c('simpledraw', 'src'),
    'ofp:gridsnap/': c('labs', 'gridsnap', 'src'),
    'ofp:opencalque/': c('labs', 'opencalque', 'src'),
    'ofp:sweethome3d/': c('labs', 'sweethome3d', 'src'),
  };
}

/** Where a specifier resolves, or undefined if it is not one of the pinned ones. */
export function resolveStaged(targets, spec) {
  if (Object.hasOwn(targets, spec) && !spec.endsWith('/')) return targets[spec];
  for (const [prefix, dir] of Object.entries(targets)) {
    if (prefix.endsWith('/') && spec.startsWith(prefix)) {
      const base = resolve(dir);
      const out = resolve(base, spec.slice(prefix.length));
      if (!out.startsWith(base + sep)) fail(`${spec} leaves its component`);
      return out;
    }
  }
  return undefined;
}

/**
 * esbuild plugin: pinned specifiers to the staging, and ajv (which OFP's
 * checks import) to the site's own node_modules wherever the staging is.
 */
export function stagingPlugin(staging, siteRoot) {
  const targets = stagedTargets(staging);
  return {
    name: 'ofp-staging',
    setup(build) {
      build.onResolve({ filter: /^(ofp:|openfloorplan-spec\/|@open-scale-drawing\/)/ }, (args) => {
        const path = resolveStaged(targets, args.path);
        if (!path) return { errors: [{ text: `no pinned source for ${args.path}` }] };
        if (!existsSync(path)) return { errors: [{ text: `${args.path} resolves to ${path}, which is not staged` }] };
        return { path };
      });
      build.onResolve({ filter: /^(ajv|ajv-formats)(\/|$)/ }, async (args) => {
        if (args.pluginData === 'site') return undefined;
        return build.resolve(args.path, { kind: args.kind, resolveDir: siteRoot, pluginData: 'site' });
      });
    },
  };
}

// Requests a scan can see in source: the network APIs, a dynamic import whose
// address is built at run time, and an address that carries a query built
// from a value (a same-origin request could carry file content that way).
export const NETWORK_TOKENS = [/\.search\s*=(?!=)/, /\bsearchParams\s*\.\s*(set|append)\b/, /\bimport\s*\(\s*`/, /\bimport\s*\(\s*[^'"`\s)]/, /\?\$\{/, /['"`]\/[^'"`\s]*\?['"`]\s*\+/, /\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bsendBeacon\b/, /\bWebSocket\b/, /\bEventSource\b/, /\bimportScripts\b/, /\bnew\s+Image\b/];
export const STORAGE_TOKENS = [/\blocalStorage\b/, /\bsessionStorage\b/, /\bindexedDB\b/, /\bcaches\./, /\bdocument\.cookie\b/, /\bserviceWorker\b/, /\bnavigator\.storage\b/];

const LOADERS = { '.ts': 'ts', '.mts': 'ts', '.js': 'js', '.mjs': 'js', '.cjs': 'js' };

/** Source without its comments, by esbuild's own parse. JSON has none. */
export function withoutComments(path, text) {
  const ext = Object.keys(LOADERS).find((e) => path.endsWith(e));
  if (!ext) return text;
  return transformSync(text, { loader: LOADERS[ext], legalComments: 'none', format: 'esm', target: 'esnext' }).code;
}

/** Every network and storage token in the inputs; each hit as `path: token`. */
export function scanInputs(files) {
  const hits = [];
  for (const { path, text } of files) {
    const code = withoutComments(path, text);
    for (const re of [...NETWORK_TOKENS, ...STORAGE_TOKENS]) if (re.test(code)) hits.push(`${path}: ${re.source}`);
  }
  return hits;
}

/** How many inputs came from each staged component and from src/app. */
export function inputCounts(inputs, staging, appDir) {
  const counts = { spec: 0, renderer: 0, simpledraw: 0, labs: 0, app: 0 };
  for (const abs of inputs) {
    const fromStaging = relative(staging, abs);
    if (!fromStaging.startsWith('..')) {
      const c = fromStaging.split(sep)[0];
      if (c in counts) counts[c]++;
    } else if (!relative(appDir, abs).startsWith('..')) counts.app++;
  }
  return counts;
}

/** The npm packages an input list holds, by their node_modules folder. */
export function npmPackages(inputs) {
  const out = new Set();
  for (const p of inputs) {
    const m = /node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)/.exec(p);
    if (m) out.add(m[1].replace(/\\/g, '/'));
  }
  return [...out].sort();
}

/**
 * Each output's role from the metafile: a page script, the worker core, a
 * format's chunk (a dynamically imported converter), or a shared chunk.
 * Anything else is unclassified, which fails the build.
 */
export function classifyOutputs(metafile, outRoot, appDir) {
  const roles = {};
  for (const [out, info] of Object.entries(metafile.outputs)) {
    const name = relative(outRoot, resolve(out)).split(sep).join('/');
    const entry = info.entryPoint ? relative(appDir, resolve(info.entryPoint)).split(sep).join('/') : undefined;
    let role;
    if (entry === 'converter-page.ts' || entry === 'viewer-page.ts') role = 'page';
    else if (entry === 'worker.ts') role = 'worker';
    else if (entry && /^engine\/formats\/(simpledraw|gridsnap|opencalque|sweethome3d)\.ts$/.test(entry)) role = 'format';
    else if (!entry && name.endsWith('.js')) role = 'shared';
    roles[name] = role ?? 'unclassified';
  }
  return roles;
}

// Gzip ceilings: the largest output of each role as first built, plus 25%.
// A pin move that breaches one is a size change to look at, not to wave through.
// format re-baselined at SimpleDraw converter e79d071 (115,927 bytes + 25%): the
// converter now converts every element kind.
// total re-baselined when the Gridsnap converter joined (352,121 bytes + 25%): one
// more format chunk, loaded only when a conversion needs it.
export const BUDGETS = { page: 3_700, worker: 107_000, format: 145_000, shared: 64_000, total: 440_000 };

/** The input hash: every input's content, by path, plus the files that decide the build. */
export function inputHash(siteRoot, inputs, extra) {
  const h = createHash('sha256');
  for (const p of [...inputs].sort()) {
    h.update(`${p}\0`);
    h.update(readFileSync(resolve(siteRoot, p)));
    h.update('\0');
  }
  for (const [k, v] of Object.entries(extra)) h.update(`${k}\0${v}\0`);
  return h.digest('hex');
}

/** The files besides the inputs that decide what the build makes. */
export function hashExtras(siteRoot, toolsDir) {
  return {
    'scripts/build-app.mjs': readFileSync(join(siteRoot, 'scripts', 'build-app.mjs'), 'utf8'),
    esbuild: esbuildVersion,
    'pins.json': readFileSync(join(toolsDir, 'pins.json'), 'utf8'),
    'converters.json': readFileSync(join(siteRoot, 'converters.json'), 'utf8'),
  };
}

/** Whether the built app matches its inputs today: the manifest's hash, recomputed. */
export function checkFresh(siteRoot, toolsDir) {
  const file = join(toolsDir, 'app', 'manifest.json');
  if (!existsSync(file)) fail(`no ${file}: run scripts/build-app.mjs`);
  const m = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(m.inputs) || !m.inputs.length) fail('the manifest records no inputs');
  for (const p of m.inputs) if (!existsSync(resolve(siteRoot, p))) fail(`an input of the build is gone: ${p}`);
  const now = inputHash(siteRoot, m.inputs, hashExtras(siteRoot, toolsDir));
  if (now !== m.inputHash) fail('the app is stale: its inputs changed since it was built; run scripts/build-app.mjs');
  return m;
}
