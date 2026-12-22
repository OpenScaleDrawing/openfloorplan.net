// Builds the whole site from a synthetic two-version repo, into its own
// directories, with every production check switched on. This exercises what
// would otherwise first run on the first real new release: 0.0.1 superseded,
// the redirects and llms.txt moving to 0.0.2, and the publishing switch in
// production and in previews.
import { beforeAll, expect, test } from 'bun:test';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { cleanEnv, git, makeSyntheticRepo, run, tmpRoot } from './helpers.mjs';
import { pages } from '../src/data/pages.mjs';

const base = join(tmpRoot, 'fixture');
const dataDir = join(base, 'data');
let repo;

beforeAll(() => {
  rmSync(base, { recursive: true, force: true });
  repo = makeSyntheticRepo(join(base, 'repo'));
  mkdirSync(dataDir, { recursive: true });
  const env = cleanEnv({ OFP_DATA_DIR: dataDir, OFP_REPO_DIR: repo.dir });
  for (const [version, commit] of Object.entries(repo.commits)) {
    const r = run(
      ['scripts/versions-record.mjs', version, commit, '--file', join(dataDir, 'versions.json'), '--repo', repo.dir, '--anchor', '153-operation-and-leaves'],
      env,
    );
    if (r.status !== 0) console.error(r.out);
    expect(r.status).toBe(0);
  }
  const fetched = run(['scripts/fetch-versions.mjs'], env);
  if (fetched.status !== 0) console.error(fetched.out);
  expect(fetched.status).toBe(0);
  // Bun's default 5 s is too short for several git and bun subprocesses on a
  // busy machine; the hook then fails as "timed out" with status null.
}, 120_000);

/** Build into its own output dir with the case's environment; returns verify-dist's output. */
function build(name, extra) {
  const outDir = join(base, name);
  const env = cleanEnv({ OFP_DATA_DIR: dataDir, OFP_OUT_DIR: outDir, OFP_REPO_DIR: repo.dir, ...extra });
  let out = '';
  // Never `check` here: it runs `bun test`, which would recurse.
  for (const step of [['x', 'astro', 'build'], ['scripts/write-edge-files.mjs'], ['scripts/verify-dist.mjs']]) {
    const r = run(step, env);
    out += r.out;
    if (r.status !== 0) console.error(r.out);
    expect(r.status).toBe(0);
  }
  return { outDir, out };
}

const unpublished = pages.filter((p) => !p.published);

test(
  'production: superseded 0.0.1, no unpublished pages, verify-dist passes',
  () => {
    const { outDir, out } = build('production', { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'deploy' });
    expect(out).toContain('verify-dist: production build, latest version 0.0.2');
    for (const p of unpublished) expect(existsSync(join(outDir, p.slug, 'index.html'))).toBe(false);
    expect(readFileSync(join(outDir, '_redirects'), 'utf8')).toContain('/spec/ /spec/0.0.2/ 302');
    expect(readFileSync(join(outDir, 'spec/0.0.1/index.html'), 'utf8')).toContain('Superseded by');
  },
  300_000,
);

test(
  'preview: unpublished pages built, no analytics, verify-dist passes',
  () => {
    const { outDir, out } = build('preview', { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'feature' });
    expect(out).toContain('verify-dist: preview build');
    expect(out).toContain('GoatCounter expected nowhere');
    for (const p of unpublished) expect(existsSync(join(outDir, p.slug, 'index.html'))).toBe(true);
  },
  300_000,
);

test(
  'DEV=true and MODE=development in the environment do not make a production build a preview',
  () => {
    const { outDir, out } = build('production-dev-env', {
      WORKERS_CI: '1', WORKERS_CI_BRANCH: 'deploy', DEV: 'true', MODE: 'development',
    });
    expect(out).toContain('verify-dist: production build');
    for (const p of unpublished) expect(existsSync(join(outDir, p.slug, 'index.html'))).toBe(false);
  },
  300_000,
);

test(
  'a moved tag fails the fetch, naming the tag',
  () => {
    git(repo.dir, ['commit', '-q', '--allow-empty', '-m', 'later'], repo.env);
    git(repo.dir, ['tag', '-f', '-a', 'v0.0.2', '-m', 'moved'], repo.env);
    const moved = run(['scripts/fetch-versions.mjs'], cleanEnv({ OFP_DATA_DIR: dataDir, OFP_REPO_DIR: repo.dir }));
    expect(moved.status).not.toBe(0);
    expect(moved.out).toContain('tag v0.0.2');
  },
  60_000,
);
