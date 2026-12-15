// Builds the whole site from a synthetic two-version repo, into its own
// directories, with every production check switched on. This exercises what
// would otherwise first run on the first real new release.
//
// Milestone 1 runs verify-dist's core set; milestone 2 adds the superseded
// version, redirects, llms.txt and the production/preview cases.
import { expect, test } from 'bun:test';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { cleanEnv, git, makeSyntheticRepo, run, tmpRoot } from './helpers.mjs';

const base = join(tmpRoot, 'fixture');

test(
  'a two-version site builds and passes verify-dist; a moved tag fails naming it',
  () => {
    rmSync(base, { recursive: true, force: true });
    const repo = makeSyntheticRepo(join(base, 'repo'));
    const dataDir = join(base, 'data');
    const outDir = join(base, 'dist');
    mkdirSync(dataDir, { recursive: true });
    const env = cleanEnv({ OFP_DATA_DIR: dataDir, OFP_OUT_DIR: outDir, OFP_REPO_DIR: repo.dir });
    const versionsFile = join(dataDir, 'versions.json');

    for (const [version, commit] of Object.entries(repo.commits)) {
      const r = run(['scripts/versions-record.mjs', version, commit, '--file', versionsFile, '--repo', repo.dir], env);
      expect(r.out).toContain(`${version} at`);
      expect(r.status).toBe(0);
    }

    // Never `check` here: it runs `bun test`, which would recurse.
    for (const step of [
      ['scripts/fetch-versions.mjs'],
      ['x', 'astro', 'build'],
      ['scripts/write-edge-files.mjs'],
      ['scripts/verify-dist.mjs'],
    ]) {
      const r = run(step, env);
      if (r.status !== 0) console.error(r.out);
      expect(r.status).toBe(0);
    }

    // Move v0.0.2 to a new commit: the build must fail, naming the tag.
    git(repo.dir, ['commit', '-q', '--allow-empty', '-m', 'later'], repo.env);
    git(repo.dir, ['tag', '-f', '-a', 'v0.0.2', '-m', 'moved'], repo.env);
    const moved = run(['scripts/fetch-versions.mjs'], env);
    expect(moved.status).not.toBe(0);
    expect(moved.out).toContain('tag v0.0.2');
  },
  300_000,
);
