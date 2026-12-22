// Reads files from the OpenFloorPlan repo exactly as stored in git.
//
// Never through a checkout or `git archive`: on Windows with core.autocrlf
// both rewrite line endings, and the published bytes would no longer match
// the tagged ones. `git cat-file blob` returns the stored bytes everywhere.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { rmSync } from 'node:fs';

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/**
 * Environment that gives git an auth header without putting the token on a
 * command line or in any config file. Only used if OFP_GITHUB_TOKEN is set
 * (the OpenFloorPlan repo is public, so normally it is not).
 */
function authEnv(token) {
  if (!token) return process.env;
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64');
  return {
    ...process.env,
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'http.extraHeader',
    GIT_CONFIG_VALUE_0: `Authorization: Basic ${basic}`,
  };
}

/**
 * Open the source repo: a local checkout's object store if `repoDir` is given,
 * otherwise a fresh bare, blobless clone into `cacheDir` (deleted first, so a
 * tag moved on the remote is never hidden by a stale cache).
 */
export function openSource({ repoDir, remoteUrl, cacheDir, token }) {
  if (repoDir) return { cwd: repoDir, env: process.env, remote: false, close() {} };
  rmSync(cacheDir, { recursive: true, force: true });
  const env = authEnv(token);
  try {
    execFileSync('git', ['clone', '--bare', '--filter=blob:none', '--quiet', remoteUrl, cacheDir], {
      env,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
  } catch (e) {
    // Never echo the environment: it may carry the token.
    throw new Error(`could not clone ${remoteUrl}: ${String(e.stderr || '').trim()}`);
  }
  return {
    cwd: cacheDir,
    env,
    remote: true,
    close() {
      rmSync(cacheDir, { recursive: true, force: true });
    },
  };
}

export function git(src, args) {
  return execFileSync('git', args, { cwd: src.cwd, env: src.env, maxBuffer: 256 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
}

/**
 * From `git ls-remote` output, the commit a tag points to. An annotated tag
 * is listed twice: the tag object, then a `^{}` line with the commit. Only
 * the peeled line names the commit.
 */
export function parseLsRemote(text, tag) {
  const refs = new Map();
  for (const line of text.split(/\r?\n/)) {
    const [sha, ref] = line.trim().split(/\s+/);
    if (sha && ref) refs.set(ref, sha);
  }
  return refs.get(`refs/tags/${tag}^{}`) ?? refs.get(`refs/tags/${tag}`) ?? null;
}

/** The commit `tag` points to, from the remote if there is one. */
export function tagCommit(src, tag) {
  if (src.remote) {
    const out = git(src, ['ls-remote', 'origin', `refs/tags/${tag}`, `refs/tags/${tag}^{}`]).toString();
    return parseLsRemote(out, tag);
  }
  try {
    return git(src, ['rev-parse', '--verify', '--quiet', `${tag}^{commit}`]).toString().trim();
  } catch {
    return null;
  }
}

export function listFiles(src, commit) {
  return git(src, ['ls-tree', '-r', '--name-only', commit])
    .toString()
    .split('\n')
    .filter(Boolean);
}

export function readBlob(src, commit, path) {
  return git(src, ['cat-file', 'blob', `${commit}:${path}`]);
}

/** The files the site publishes from a version, out of everything in its tree. */
export function publishable(paths, version) {
  return paths
    .filter(
      (p) =>
        p === 'spec/openfloorplan.md' ||
        p === `schema/openfloorplan-${version}.schema.json` ||
        p.startsWith('examples/') ||
        p.startsWith('conformance/'),
    )
    .sort();
}

/**
 * Compare the recorded hashes with the files found. Returns a list of
 * problems, empty if they match exactly.
 */
export function compareHashes(recorded, actual) {
  const problems = [];
  if (!recorded || typeof recorded !== 'object' || !Object.keys(recorded).length)
    return ['no recorded file hashes (run versions:record)'];
  for (const [path, hash] of Object.entries(actual)) {
    if (!(path in recorded)) problems.push(`${path}: not in the recorded list`);
    else if (recorded[path] !== hash) problems.push(`${path}: hash differs from the recorded one`);
  }
  for (const path of Object.keys(recorded))
    if (!(path in actual)) problems.push(`${path}: recorded but missing from the commit`);
  return problems;
}
