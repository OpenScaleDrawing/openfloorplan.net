// Stage the pinned converter sources the in-browser app is built from.
//
// converters.json pins four components, each to one commit of one repo. For
// each, the pinned files are read with `git cat-file blob` (never a checkout,
// whose line endings can differ) from a local store or from a depth-1 fetch of
// that one commit, and written under <toolsDir>/converters/<component>/; test
// inputs go under <toolsDir>/converters-test/<component>/. Every output
// directory is emptied first. pins.json records what was staged.
//
// Whether each pin is on its repo's main branch is checked from a
// commits-only clone (or, from a local store, its origin/main, which is not
// authoritative). A pin off main is refused in production and on a build of
// main, and is a warning anywhere else; --allow-unmerged-pins makes it a
// warning everywhere. Any other failure of the check fails in every mode.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileFormats } from '../../src/data/file-formats.mjs';
import { githubSlug, githubSlugs, markdownHeadings } from '../../src/app/report/slug.ts';
import { listFiles } from './git-source.mjs';

export const COMPONENTS = ['spec', 'renderer', 'simpledraw', 'labs'];
export const AJV_VERSIONS = { ajv: '8.20.0', 'ajv-formats': '3.0.1' };

export class ConvertersError extends Error {}
const fail = (msg) => { throw new ConvertersError(msg); };
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Read and check converters.json. */
export function readConfig(file) {
  let cfg;
  try {
    cfg = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    fail(`cannot read ${file}: ${e.message}`);
  }
  for (const c of COMPONENTS) {
    const p = cfg?.[c];
    if (!p) fail(`${file}: no ${c} component`);
    if (!/^[\w.-]+\/[\w.-]+$/.test(p.repo ?? '')) fail(`${c}: repo must be owner/name`);
    if (!/^[0-9a-f]{40}$/.test(p.commit ?? '')) fail(`${c}: commit must be a full SHA`);
    if (!Array.isArray(p.paths) || !p.paths.length) fail(`${c}: no paths`);
    for (const k of ['testPaths', 'testFiles']) if (!Array.isArray(p[k])) fail(`${c}: ${k} must be a list`);
  }
  const extra = Object.keys(cfg).filter((k) => !COMPONENTS.includes(k));
  if (extra.length) fail(`${file}: unknown components ${extra.join(', ')}`);
  return cfg;
}

/** `github:Owner/Repo#sha` and `git+https://github.com/Owner/Repo.git#sha` as `Owner/Repo#sha`. */
export function normaliseGitDep(spec) {
  if (typeof spec !== 'string') return null;
  let m = /^github:([\w.-]+\/[\w.-]+?)(?:\.git)?#([0-9a-f]{40})$/.exec(spec);
  if (!m) m = /^git\+https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?#([0-9a-f]{40})$/.exec(spec);
  return m ? `${m[1]}#${m[2]}` : null;
}

const runGit = (cwd, args, env = process.env) =>
  spawnSync('git', args, { cwd, env, encoding: 'buffer', maxBuffer: 256 << 20 });

/**
 * Open a component's source: a local store, or a depth-1 fetch of the pinned
 * commit plus a commits-only clone for ancestry, in a cache directory emptied
 * first.
 */
function openComponent(name, pin, { env, cacheRoot, repoUrl }) {
  const local = pin.localStore && env[pin.localStore];
  if (local) {
    const cwd = resolve(local);
    return { src: { cwd, env, remote: false }, ancestry: { cwd, ref: 'refs/remotes/origin/main' }, authoritative: false };
  }
  const url = repoUrl(pin.repo);
  const dir = join(cacheRoot, name);
  rmSync(dir, { recursive: true, force: true });
  const content = join(dir, 'content');
  const commits = join(dir, 'commits');
  mkdirSync(content, { recursive: true });
  for (const [args, cwd] of [
    [['init', '--bare', '--quiet', content], dir],
    [['fetch', '--depth', '1', '--quiet', url, pin.commit], content],
    [['clone', '--bare', '--filter=tree:0', '--quiet', url, commits], dir],
  ]) {
    const r = runGit(cwd, args, env);
    if (r.status !== 0) fail(`${name}: git ${args[0]} of ${pin.repo} at ${pin.commit} failed: ${String(r.stderr).trim()}`);
  }
  return { src: { cwd: content, env, remote: true }, ancestry: { cwd: commits, ref: 'refs/heads/main' }, authoritative: true };
}

/** P3's three outcomes: 0 on main, 1 not on main, anything else a failure. */
export function onMain(ancestry, commit, env = process.env) {
  const r = runGit(ancestry.cwd, ['merge-base', '--is-ancestor', commit, ancestry.ref], env);
  if (r.status === 0) return true;
  if (r.status === 1) return false;
  fail(`ancestry check of ${commit} against ${ancestry.ref} failed (exit ${r.status}): ${String(r.stderr).trim()}`);
}

function isCommit(src, sha) {
  const r = runGit(src.cwd, ['cat-file', '-t', sha], src.env);
  return r.status === 0 && String(r.stdout).trim() === 'commit';
}

/** Many blobs in one `git cat-file --batch`: the stored bytes, as readBlob gives them. */
function readBlobs(src, commit, files) {
  if (!files.length) return [];
  const r = spawnSync('git', ['cat-file', '--batch'], { cwd: src.cwd, env: src.env, input: files.map((f) => `${commit}:${f}\n`).join(''), maxBuffer: 1 << 30 });
  if (r.status !== 0) fail(`git cat-file --batch failed: ${String(r.stderr).trim()}`);
  const out = r.stdout;
  const blobs = [];
  let at = 0;
  for (const f of files) {
    const nl = out.indexOf(10, at);
    const header = out.subarray(at, nl).toString();
    const m = /^[0-9a-f]{40} blob (\d+)$/.exec(header);
    if (!m) fail(`cannot read ${f} at ${commit}: ${header}`);
    const size = Number(m[1]);
    blobs.push(Buffer.from(out.subarray(nl + 1, nl + 1 + size)));
    at = nl + 1 + size + 1;
  }
  return blobs;
}

function stage(src, commit, all, paths, dest, { name, filter = () => true, exact = false }) {
  let n = 0;
  for (const p of paths) {
    const files = exact ? all.filter((f) => f === p) : all.filter((f) => (f === p || f.startsWith(`${p}/`)) && filter(f));
    if (!files.length) fail(`${name}: no files under ${p} at ${commit}`);
    readBlobs(src, commit, files).forEach((buf, i) => {
      const out = join(dest, files[i]);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, buf);
    });
    n += files.length;
  }
  return n;
}

/**
 * Fetch and check every component. Returns the pins written. Throws
 * ConvertersError on any failure; warnings go to `log`.
 */
export function fetchConverters({ config, toolsDir, versionsFile, siteRoot, env = process.env, strict, allowUnmerged = false, log = console.log, repoUrl = (r) => `https://github.com/${r}.git` }) {
  const started = Date.now();
  const convertersDir = join(toolsDir, 'converters');
  const testDir = join(toolsDir, 'converters-test');
  const pins = [];
  const counts = {};
  for (const name of COMPONENTS) {
    const pin = config[name];
    const opened = openComponent(name, pin, { env, cacheRoot: join(toolsDir, '.git-cache'), repoUrl });
    const { src } = opened;
    if (!isCommit(src, pin.commit)) fail(`${name}: ${pin.commit} is not a commit in ${pin.repo}`);
    const main = onMain(opened.ancestry, pin.commit, env);
    const note = opened.authoritative ? '' : ' (local store: not authoritative)';
    if (!main) {
      const msg = `${name}: ${pin.commit.slice(0, 7)} is not on ${pin.repo} main${note}`;
      if (strict && !allowUnmerged) fail(`${msg}; a production build, or a build of main, needs every pin on main`);
      log(`fetch-converters: warning: ${msg}`);
    }
    const out = join(convertersDir, name);
    const testOut = join(testDir, name);
    rmSync(out, { recursive: true, force: true });
    rmSync(testOut, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    mkdirSync(testOut, { recursive: true });
    const all = listFiles(src, pin.commit);
    counts[name] = {
      staged: stage(src, pin.commit, all, pin.paths, out, { name }),
      test: stage(src, pin.commit, all, pin.testPaths, testOut, { name, filter: (f) => f.endsWith('.json') })
        + stage(src, pin.commit, all, pin.testFiles, testOut, { name, exact: true }),
    };
    pins.push({ component: name, repo: pin.repo, commit: pin.commit, short: pin.commit.slice(0, 7), onMain: main, authoritative: opened.authoritative });
  }

  checkSpec(convertersDir, config, versionsFile, siteRoot);
  checkSpecPins(convertersDir, config);
  checkLossHeadings(convertersDir);

  writeFileSync(join(toolsDir, 'pins.json'), `${JSON.stringify(pins, null, 2)}\n`);
  for (const p of pins) {
    log(`fetch-converters: ${p.component} at ${p.short}${p.onMain ? '' : ' (not on main)'}: ${counts[p.component].staged} files staged, ${counts[p.component].test} test files`);
  }
  log(`fetch-converters: done in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  return pins;
}

/** The staged schema is the published 0.0.1 schema, and ajv is the version the checks were written for. */
function checkSpec(dir, config, versionsFile, siteRoot) {
  const schemaPath = 'schema/openfloorplan-0.0.1.schema.json';
  const schema = readFileSync(join(dir, 'spec', schemaPath));
  const versions = JSON.parse(readFileSync(versionsFile, 'utf8'));
  const recorded = versions.find((v) => v.version === '0.0.1')?.files?.[schemaPath];
  if (!recorded) fail(`versions.json records no hash for ${schemaPath}`);
  if (sha256(schema) !== recorded) fail(`spec: the staged ${schemaPath} does not hash to the published one`);
  const lock = JSON.parse(readFileSync(join(dir, 'spec', 'package-lock.json'), 'utf8'));
  for (const [pkg, want] of Object.entries(AJV_VERSIONS)) {
    const locked = lock?.packages?.[`node_modules/${pkg}`]?.version;
    if (locked !== want) fail(`spec: OpenFloorPlan's lock has ${pkg} ${locked ?? 'missing'}, the site pins ${want}`);
    const installedFile = join(siteRoot, 'node_modules', pkg, 'package.json');
    const installed = existsSync(installedFile) ? JSON.parse(readFileSync(installedFile, 'utf8')).version : undefined;
    if (installed !== want) fail(`the site has ${pkg} ${installed ?? 'not installed'}; it must be ${want}`);
  }
}

/** SimpleDraw and the renderer pin the same OpenFloorPlan commit as the spec component. */
export function checkSpecPins(dir, config) {
  const want = `${config.spec.repo}#${config.spec.commit}`;
  for (const [name, file] of [['simpledraw', 'package.json'], ['renderer', 'packages/svg-renderer/package.json']]) {
    const pkg = JSON.parse(readFileSync(join(dir, name, file), 'utf8'));
    const dep = pkg.dependencies?.['openfloorplan-spec'] ?? pkg.devDependencies?.['openfloorplan-spec'];
    const got = normaliseGitDep(dep);
    if (got !== want) fail(`${name}: pins openfloorplan-spec ${dep ?? '(none)'}; the spec component is ${want}`);
  }
}

/** Every loss-description link's fragment matches a heading in the staged file. */
export function checkLossHeadings(dir) {
  let checked = 0;
  for (const f of fileFormats) {
    if (!f.losses) continue;
    const file = join(dir, f.component, f.losses.path);
    if (!existsSync(file)) fail(`${f.key}: ${f.losses.path} is not staged`);
    const slugs = githubSlugs(markdownHeadings(readFileSync(file, 'utf8')));
    for (const h of [f.losses.toOfp, f.losses.fromOfp]) {
      if (h === null) continue;
      if (!slugs.includes(githubSlug(h))) fail(`${f.key}: no heading "${h}" (#${githubSlug(h)}) in ${f.losses.path}`);
      checked++;
    }
  }
  if (!checked) fail('no loss-description heading was checked');
  return checked;
}

/**
 * Stage the plans the Examples page shows, from demo-examples.json: OFP files
 * pinned to one commit of their repo, each with its SHA-256. They are pinned
 * apart from the `spec` component because moving that pin means moving the
 * converters' own pin of the spec; these are inputs, not code. Written to
 * <toolsDir>/demo-examples/<file name>, emptied first. Fails on a bad config,
 * no files, a hash that differs, or (when strict) a commit off main.
 */
export function fetchDemoExamples({ configFile, toolsDir, env = process.env, strict, allowUnmerged = false, log = console.log, repoUrl = (r) => `https://github.com/${r}.git` }) {
  let cfg;
  try {
    cfg = JSON.parse(readFileSync(configFile, 'utf8'));
  } catch (e) {
    fail(`cannot read ${configFile}: ${e.message}`);
  }
  if (!/^[\w.-]+\/[\w.-]+$/.test(cfg?.repo ?? '')) fail('demo examples: repo must be owner/name');
  if (!/^[0-9a-f]{40}$/.test(cfg.commit ?? '')) fail('demo examples: commit must be a full SHA');
  const files = Object.keys(cfg.files ?? {});
  if (!files.length) fail('demo examples: no files listed');
  const opened = openComponent('demo-examples', cfg, { env, cacheRoot: join(toolsDir, '.git-cache'), repoUrl });
  const { src } = opened;
  if (!isCommit(src, cfg.commit)) fail(`demo examples: ${cfg.commit} is not a commit in ${cfg.repo}`);
  if (!onMain(opened.ancestry, cfg.commit, env)) {
    const msg = `demo examples: ${cfg.commit.slice(0, 7)} is not on ${cfg.repo} main${opened.authoritative ? '' : ' (local store: not authoritative)'}`;
    if (strict && !allowUnmerged) fail(`${msg}; a production build, or a build of main, needs it on main`);
    log(`fetch-demo-examples: warning: ${msg}`);
  }
  const out = join(toolsDir, 'demo-examples');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const blobs = readBlobs(src, cfg.commit, files);
  blobs.forEach((buf, i) => {
    const got = sha256(buf);
    if (got !== cfg.files[files[i]]) fail(`demo examples: ${files[i]} at ${cfg.commit.slice(0, 7)} hashes to ${got}, not the recorded ${cfg.files[files[i]]}`);
    writeFileSync(join(out, files[i].split('/').pop()), buf);
  });
  log(`fetch-demo-examples: at ${cfg.commit.slice(0, 7)}: ${blobs.length} files hashed and staged`);
  return blobs.length;
}
