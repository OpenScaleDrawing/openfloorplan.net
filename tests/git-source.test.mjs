import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { compareHashes, openSource, parseLsRemote, readBlob, sha256 } from '../scripts/lib/git-source.mjs';
import { git, gitEnv, tmpRoot, write } from './helpers.mjs';
import { mkdirSync, rmSync } from 'node:fs';

describe('parseLsRemote', () => {
  const tagObj = 'a'.repeat(40);
  const commit = 'b'.repeat(40);
  test('an annotated tag resolves to the peeled commit, not the tag object', () => {
    const out = `${tagObj}\trefs/tags/v0.0.1\n${commit}\trefs/tags/v0.0.1^{}\n`;
    expect(parseLsRemote(out, 'v0.0.1')).toBe(commit);
  });
  test('a lightweight tag resolves to its own line', () => {
    expect(parseLsRemote(`${commit}\trefs/tags/v0.0.1\n`, 'v0.0.1')).toBe(commit);
  });
  test('a missing tag is null', () => {
    expect(parseLsRemote('', 'v0.0.1')).toBeNull();
  });
});

describe('compareHashes', () => {
  const rec = { 'a.json': '1', 'b.json': '2' };
  test('identical lists match', () => expect(compareHashes(rec, { ...rec })).toEqual([]));
  test('a changed file is reported', () =>
    expect(compareHashes(rec, { 'a.json': '1', 'b.json': 'x' })).toEqual(['b.json: hash differs from the recorded one']));
  test('a missing file is reported', () =>
    expect(compareHashes(rec, { 'a.json': '1' })).toEqual(['b.json: recorded but missing from the commit']));
  test('an extra file is reported', () =>
    expect(compareHashes(rec, { ...rec, 'c.json': '3' })).toEqual(['c.json: not in the recorded list']));
  test('an empty record fails', () => expect(compareHashes({}, rec).length).toBe(1));
  test('no record fails', () => expect(compareHashes(undefined, rec).length).toBe(1));
});

test('readBlob returns stored bytes even with core.autocrlf=true', () => {
  const dir = join(tmpRoot, 'autocrlf');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const env = gitEnv(dir);
  git(dir, ['init', '-q'], env);
  git(dir, ['config', 'core.autocrlf', 'true'], env);
  write(dir, 'f.txt', 'line one\nline two\n');
  git(dir, ['add', 'f.txt'], env);
  git(dir, ['commit', '-q', '-m', 'x'], env);
  const commit = git(dir, ['rev-parse', 'HEAD'], env);
  const src = openSource({ repoDir: dir });
  const buf = readBlob({ ...src, env }, commit, 'f.txt');
  expect(buf.toString()).toBe('line one\nline two\n');
  expect(sha256(buf)).toBe(sha256(Buffer.from('line one\nline two\n')));
});
