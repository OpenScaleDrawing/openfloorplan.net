// fetchDemoExamples against a synthetic repo read as a local store: the
// listed files are staged when every hash matches, and anything else fails.
import { beforeAll, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ConvertersError, fetchDemoExamples } from '../scripts/lib/converters.mjs';
import { git, gitEnv, tmpRoot, write } from './helpers.mjs';

const root = join(tmpRoot, 'fetch-demo-examples');
const repoDir = join(root, 'repo');
const A = '{"openfloorplan":"0.0.1","metadata":{"name":"A"}}\n';
const sha = (s) => createHash('sha256').update(s).digest('hex');
let commit;

beforeAll(() => {
  rmSync(root, { recursive: true, force: true });
  mkdirSync(repoDir, { recursive: true });
  const env = gitEnv(repoDir);
  git(repoDir, ['init', '-q', '-b', 'main'], env);
  write(repoDir, 'examples/a.json', A);
  write(repoDir, 'examples/b.json', '{}\n');
  git(repoDir, ['add', '-A'], env);
  git(repoDir, ['commit', '-q', '-m', 'main'], env);
  commit = git(repoDir, ['rev-parse', 'HEAD'], env);
  git(repoDir, ['update-ref', 'refs/remotes/origin/main', commit], env);
});

function stage (name, files) {
  const configFile = join(root, `${name}.json`);
  writeFileSync(configFile, JSON.stringify({ repo: 'Owner/Repo', localStore: 'DEMO_STORE', commit, files }));
  const toolsDir = join(root, name);
  const n = fetchDemoExamples({ configFile, toolsDir, env: { ...process.env, DEMO_STORE: repoDir }, strict: true, log: () => {} });
  return { n, dir: join(toolsDir, 'demo-examples') };
}

test('stages each listed file under its name when its hash matches, and only those', () => {
  const { n, dir } = stage('ok', { 'examples/a.json': sha(A) });
  expect(n).toBe(1);
  expect(readdirSync(dir)).toEqual(['a.json']);
  expect(readFileSync(join(dir, 'a.json'), 'utf8')).toBe(A);
});

test('a hash that differs fails, naming the file', () => {
  expect(() => stage('bad-hash', { 'examples/a.json': sha('other') })).toThrow(/examples\/a\.json .* hashes to/);
});

test('no listed files, or a file not in the commit, fails', () => {
  expect(() => stage('none', {})).toThrow(ConvertersError);
  expect(() => stage('missing', { 'examples/c.json': sha(A) })).toThrow(ConvertersError);
});

test('the real config lists the four plans with full hashes', () => {
  const cfg = JSON.parse(readFileSync('demo-examples.json', 'utf8'));
  expect(Object.keys(cfg.files).length).toBe(4);
  for (const h of Object.values(cfg.files)) expect(h).toMatch(/^[0-9a-f]{64}$/);
  expect(existsSync('scripts/fetch-demo-examples.mjs')).toBe(true);
});
