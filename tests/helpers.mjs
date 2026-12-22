// Shared test helpers: a clean environment for child processes, and a
// synthetic OpenFloorPlan repo built with git.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const repoRoot = resolve(import.meta.dir, '..');
export const tmpRoot = join(repoRoot, '.tmp');

/**
 * The parent's environment minus anything that could change what a build
 * does. Always passed explicitly: on Windows, Bun does not pass runtime edits
 * of process.env to children started with the default environment.
 */
export function cleanEnv(extra = {}) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) => !/^(WORKERS_|OFP_|GIT_)/.test(k) && !['CI', 'DEV', 'MODE', 'NODE_ENV'].includes(k),
    ),
  );
  return { ...env, ...extra };
}

/** Git with a fixed identity and none of this machine's config. */
export function gitEnv(dir) {
  const empty = join(dir, '..', 'empty-gitconfig');
  writeFileSync(empty, '');
  return cleanEnv({
    GIT_AUTHOR_NAME: 'Fixture',
    GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Fixture',
    GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
    GIT_CONFIG_GLOBAL: empty,
    GIT_CONFIG_NOSYSTEM: '1',
  });
}

export function git(dir, args, env) {
  return execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], {
    cwd: dir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
    .toString()
    .trim();
}

export function write(dir, path, content) {
  const full = join(dir, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

/** A version's files in the synthetic repo. */
export function versionFiles(version) {
  const id = `https://openfloorplan.net/schema/${version}/openfloorplan.schema.json`;
  return {
    'spec/openfloorplan.md': [
      `# OpenFloorPlan ${version}`,
      '',
      `- Schema: [x](../schema/openfloorplan-${version}.schema.json)`,
      '- Examples: [x](../examples/)',
      '- Reader test cases: [x](../conformance/)',
      '',
      '## Contents',
      '',
      '1. [Operation and leaves](#153-operation-and-leaves)',
      '',
      '## 15.3 Operation and leaves',
      '',
      'Text.',
      '',
      // A ring in a JSON code block, as the real spec has: "[[" here is not a placeholder.
      '```json',
      '{ "outer": [[0,0], [1,0], [1,1]] }',
      '```',
      '',
    ].join('\n'),
    [`schema/openfloorplan-${version}.schema.json`]: JSON.stringify({ $id: id, type: 'object' }, null, 2) + '\n',
    'examples/01-room.json': JSON.stringify({ version }) + '\n',
    'conformance/README.md': `# Cases for ${version}\n\nSee [the case](case.json).\n`,
    'conformance/case.json': JSON.stringify({ case: version }) + '\n',
  };
}

/**
 * Make a fresh synthetic repo with annotated tags v0.0.1 and v0.0.2.
 * Returns { dir, env, commits }.
 */
export function makeSyntheticRepo(dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const env = gitEnv(dir);
  git(dir, ['init', '-q', '-b', 'main'], env);
  const commits = {};
  for (const version of ['0.0.1', '0.0.2']) {
    rmSync(join(dir, 'schema'), { recursive: true, force: true });
    for (const [p, c] of Object.entries(versionFiles(version))) write(dir, p, c);
    git(dir, ['add', '-A'], env);
    git(dir, ['commit', '-q', '-m', `version ${version}`], env);
    git(dir, ['tag', '-a', `v${version}`, '-m', `v${version}`], env);
    commits[version] = git(dir, ['rev-parse', 'HEAD'], env);
  }
  return { dir, env, commits };
}

/** Run a script or tool with bun in a clean environment; returns { status, out }. */
export function run(args, env) {
  const r = spawnSync(process.execPath, args, { cwd: repoRoot, env, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}
