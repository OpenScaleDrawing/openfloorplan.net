// fetch-converters and converters:record against synthetic repos, read as
// local stores: pins on and off main in each build mode, a missing commit,
// spec-pin agreement, and recording a pin. Then the loss-description headings
// of the real staging.
import { beforeAll, describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkLossHeadings, normaliseGitDep } from '../scripts/lib/converters.mjs';
import { cleanEnv, git, gitEnv, repoRoot, run, tmpRoot, write } from './helpers.mjs';

const root = join(tmpRoot, 'fetch-converters');
const SCHEMA = '{"$id":"https://openfloorplan.net/schema/0.0.1/openfloorplan.schema.json"}\n';
const LOCK = JSON.stringify({ packages: { 'node_modules/ajv': { version: '8.20.0' }, 'node_modules/ajv-formats': { version: '3.0.1' } } });

function repo (name, files) {
  const dir = join(root, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const env = gitEnv(dir);
  git(dir, ['init', '-q', '-b', 'main'], env);
  for (const [p, c] of Object.entries(files)) write(dir, p, c);
  git(dir, ['add', '-A'], env);
  git(dir, ['commit', '-q', '-m', 'main'], env);
  const main = git(dir, ['rev-parse', 'HEAD'], env);
  git(dir, ['update-ref', 'refs/remotes/origin/main', main], env);
  // A commit off main.
  git(dir, ['checkout', '-q', '-b', 'review'], env);
  write(dir, 'review.txt', 'x');
  git(dir, ['add', '-A'], env);
  git(dir, ['commit', '-q', '-m', 'review'], env);
  const review = git(dir, ['rev-parse', 'HEAD'], env);
  return { dir, env, main, review };
}

let spec, conv, labs;
const dataDir = join(root, 'data');

function config (over = {}) {
  return {
    spec: { repo: 'OpenScaleDrawing/OpenFloorPlan', localStore: 'OFP_REPO_DIR', commit: spec.main, paths: ['scripts/checks-core.mjs', 'schema/openfloorplan-0.0.1.schema.json', 'package-lock.json', 'LICENSE'], testPaths: ['examples'], testFiles: [] },
    renderer: { repo: 'OpenScaleDrawing/ofp-converters', localStore: 'OFP_CONVERTERS_REPO_DIR', commit: conv.main, paths: ['packages/svg-renderer/src', 'packages/svg-renderer/package.json'], testPaths: [], testFiles: [] },
    simpledraw: { repo: 'OpenScaleDrawing/ofp-converters', localStore: 'OFP_CONVERTERS_REPO_DIR', commit: conv.main, paths: ['src', 'package.json'], testPaths: ['test/samples'], testFiles: [] },
    labs: { repo: 'OpenScaleDrawing/ofp-labs', localStore: 'OFP_LABS_REPO_DIR', commit: labs.main, paths: ['gridsnap/README.md', 'opencalque/README.md', 'sweethome3d/README.md'], testPaths: [], testFiles: ['sweethome3d/home.sh3d'] },
    ...over,
  };
}

function runFetch (cfg, { mode = {}, flag = false } = {}) {
  const dir = join(root, `run-${Math.random().toString(36).slice(2)}`);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'converters.json');
  writeFileSync(file, JSON.stringify(cfg));
  const tools = join(dir, 'tools');
  const env = cleanEnv({ OFP_TOOLS_DIR: tools, OFP_DATA_DIR: dataDir, OFP_REPO_DIR: spec.dir, OFP_CONVERTERS_REPO_DIR: conv.dir, OFP_LABS_REPO_DIR: labs.dir, ...mode });
  const r = run(['scripts/fetch-converters.mjs', '--config', file, ...(flag ? ['--allow-unmerged-pins'] : [])], env);
  const pinsFile = join(tools, 'pins.json');
  return { ...r, pins: existsSync(pinsFile) ? JSON.parse(readFileSync(pinsFile, 'utf8')) : null, tools, file, env };
}

const PREVIEW = { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'feature' };
const MAIN = { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' };

beforeAll(() => {
  rmSync(root, { recursive: true, force: true });
  spec = repo('spec', { 'scripts/checks-core.mjs': 'export {}\n', 'schema/openfloorplan-0.0.1.schema.json': SCHEMA, 'package-lock.json': LOCK, LICENSE: 'MIT\n', 'examples/a.json': '{}', 'examples/notes.md': '#' });
  const pinDep = (form) => form === 'github' ? `github:OpenScaleDrawing/OpenFloorPlan#${spec.main}` : `git+https://github.com/OpenScaleDrawing/OpenFloorPlan.git#${spec.main}`;
  conv = repo('conv', {
    'packages/svg-renderer/src/index.ts': 'export {}\n',
    'packages/svg-renderer/package.json': JSON.stringify({ dependencies: { 'openfloorplan-spec': pinDep('github') } }),
    'src/index.ts': 'export {}\n',
    'package.json': JSON.stringify({ dependencies: { 'openfloorplan-spec': pinDep('git+https') } }),
    'test/samples/1.json': '{}',
    'test/samples/1.png': 'x',
  });
  labs = repo('labs', {
    'gridsnap/README.md': '# GS\n\n### Gridsnap → OFP\n\n### OFP → Gridsnap\n',
    'opencalque/README.md': '# OC\n\n## What is lost each way\n',
    'sweethome3d/README.md': '# SH\n\n## What is lost\n\n### OFP → Sweet Home 3D\n\n### Sweet Home 3D → OFP\n',
    'sweethome3d/home.sh3d': 'PK',
  });
  mkdirSync(dataDir, { recursive: true });
  const hash = createHash('sha256').update(SCHEMA).digest('hex');
  writeFileSync(join(dataDir, 'versions.json'), JSON.stringify([{ version: '0.0.1', commit: 'a'.repeat(40), files: { 'schema/openfloorplan-0.0.1.schema.json': hash } }]));
});

describe('ancestry, by build mode', () => {
  test('pins on main pass in production; pins.json records them; test paths are *.json plus named files', () => {
    const r = runFetch(config());
    expect(r.status).toBe(0);
    expect(r.out).toMatch(/fetch-converters: spec at [0-9a-f]{7}: 4 files staged, 1 test files/);
    expect(r.out).toMatch(/fetch-converters: simpledraw at [0-9a-f]{7}: 2 files staged, 1 test files/);
    expect(r.out).toMatch(/fetch-converters: done in [\d.]+ s/);
    expect(r.pins.map((p) => [p.component, p.onMain])).toEqual([['spec', true], ['renderer', true], ['simpledraw', true], ['labs', true]]);
    expect(existsSync(join(r.tools, 'converters-test', 'labs', 'sweethome3d', 'home.sh3d'))).toBe(true);
    expect(existsSync(join(r.tools, 'converters-test', 'simpledraw', 'test', 'samples', '1.png'))).toBe(false);
  });

  test('a pin off main is a warning in a Preview, with onMain false', () => {
    const r = runFetch(config({ labs: { ...config().labs, commit: labs.review } }), { mode: PREVIEW });
    expect(r.status).toBe(0);
    expect(r.out).toContain('warning: labs');
    expect(r.out).toContain('not authoritative');
    expect(r.pins.find((p) => p.component === 'labs').onMain).toBe(false);
  });

  test('a pin off main fails in production and on a build of main', () => {
    const cfg = config({ simpledraw: { ...config().simpledraw, commit: conv.review } });
    for (const mode of [{}, MAIN]) {
      const r = runFetch(cfg, { mode });
      expect(r.status).toBe(1);
      expect(r.out).toContain('FAIL: simpledraw');
      expect(r.pins).toBeNull();
    }
  });

  test('a pin off main is a warning with --allow-unmerged-pins, even in production', () => {
    const r = runFetch(config({ simpledraw: { ...config().simpledraw, commit: conv.review } }), { flag: true });
    expect(r.status).toBe(0);
    expect(r.pins.find((p) => p.component === 'simpledraw').onMain).toBe(false);
  });

  test('a missing commit fails, even in a Preview', () => {
    const r = runFetch(config({ renderer: { ...config().renderer, commit: 'f'.repeat(40) } }), { mode: PREVIEW });
    expect(r.status).toBe(1);
    expect(r.out).toContain('is not a commit');
  });

  test('a path with no files fails', () => {
    const r = runFetch(config({ spec: { ...config().spec, paths: [...config().spec.paths, 'nothing-here'] } }), { mode: PREVIEW });
    expect(r.status).toBe(1);
    expect(r.out).toContain('no files under nothing-here');
  });
});

describe('spec pins agree', () => {
  test('both URL forms normalise', () => {
    const sha = 'b'.repeat(40);
    expect(normaliseGitDep(`github:OpenScaleDrawing/OpenFloorPlan#${sha}`)).toBe(`OpenScaleDrawing/OpenFloorPlan#${sha}`);
    expect(normaliseGitDep(`git+https://github.com/OpenScaleDrawing/OpenFloorPlan.git#${sha}`)).toBe(`OpenScaleDrawing/OpenFloorPlan#${sha}`);
    expect(normaliseGitDep('^1.0.0')).toBeNull();
  });

  test('a SimpleDraw package.json naming another OpenFloorPlan commit fails', () => {
    const other = repo('conv-other', {
      'packages/svg-renderer/src/index.ts': 'export {}\n',
      'packages/svg-renderer/package.json': JSON.stringify({ dependencies: { 'openfloorplan-spec': `github:OpenScaleDrawing/OpenFloorPlan#${spec.main}` } }),
      'src/index.ts': 'export {}\n',
      'package.json': JSON.stringify({ dependencies: { 'openfloorplan-spec': `git+https://github.com/OpenScaleDrawing/OpenFloorPlan.git#${'c'.repeat(40)}` } }),
      'test/samples/1.json': '{}',
    });
    const cfg = config({ renderer: { ...config().renderer, commit: other.main }, simpledraw: { ...config().simpledraw, commit: other.main } });
    const r = runFetch(cfg, { mode: { ...PREVIEW, OFP_CONVERTERS_REPO_DIR: other.dir } });
    expect(r.status).toBe(1);
    expect(r.out).toContain('simpledraw: pins openfloorplan-spec');
  });

  test('a schema that is not the published one fails', () => {
    const wrong = repo('spec-wrong', { 'scripts/checks-core.mjs': 'x', 'schema/openfloorplan-0.0.1.schema.json': '{}', 'package-lock.json': LOCK, LICENSE: 'x', 'examples/a.json': '{}' });
    const r = runFetch(config({ spec: { ...config().spec, commit: wrong.main } }), { mode: { ...PREVIEW, OFP_REPO_DIR: wrong.dir } });
    expect(r.status).toBe(1);
    expect(r.out).toContain('does not hash to the published one');
  });

  test('a loss heading the README does not have fails', () => {
    const bad = repo('labs-bad', { 'gridsnap/README.md': '# GS\n\n### Gridsnap → OFP\n\n### OFP → Gridsnap\n', 'opencalque/README.md': '# OC\n', 'sweethome3d/README.md': '# SH\n', 'sweethome3d/home.sh3d': 'PK' });
    const r = runFetch(config({ labs: { ...config().labs, commit: bad.main } }), { mode: { ...PREVIEW, OFP_LABS_REPO_DIR: bad.dir } });
    expect(r.status).toBe(1);
    expect(r.out).toContain('no heading "What is lost each way"');
  });
});

describe('converters:record', () => {
  const record = (file, env, ...args) => run(['scripts/converters-record.mjs', ...args, '--config', file], env);

  test('a failing run leaves converters.json byte-unchanged', () => {
    const { file, env } = runFetch(config());
    const before = readFileSync(file);
    const r = record(file, env, 'renderer', 'f'.repeat(40));
    expect(r.status).toBe(1);
    expect(readFileSync(file)).toEqual(before);
  });

  test('an unmerged SHA is recorded with --allow-unmerged-pins and refused without', () => {
    const { file, env } = runFetch(config());
    const before = readFileSync(file);
    const refused = record(file, env, 'labs', labs.review);
    expect(refused.status).toBe(1);
    expect(readFileSync(file)).toEqual(before);
    const ok = record(file, env, 'labs', labs.review, '--allow-unmerged-pins');
    expect(ok.status).toBe(0);
    expect(JSON.parse(readFileSync(file, 'utf8')).labs.commit).toBe(labs.review);
  });

  test('an unknown component or a short SHA is refused', () => {
    const { file, env } = runFetch(config());
    expect(record(file, env, 'nope', 'a'.repeat(40)).status).toBe(2);
    expect(record(file, env, 'labs', 'abc1234').status).toBe(2);
  });
});

test('the loss-description links match headings in the staged READMEs', () => {
  const dir = join(repoRoot, '.tools', 'converters');
  // Did-not-run is a failure: the staging must exist (bun run check runs fetch-converters first).
  expect(existsSync(join(dir, 'labs', 'opencalque', 'README.md'))).toBe(true);
  expect(checkLossHeadings(dir)).toBe(5);
});
