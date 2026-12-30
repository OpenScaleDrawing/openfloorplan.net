// Builds the whole site from a synthetic two-version repo, into its own
// directories, with every production check switched on. This exercises what
// would otherwise first run on the first real new release: 0.0.1 superseded,
// the redirects and llms.txt moving to 0.0.2, and the publishing switch in
// production and in previews.
import { beforeAll, expect, test } from 'bun:test';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { cleanEnv, git, makeSyntheticRepo, repoRoot, run, tmpRoot } from './helpers.mjs';
import { pages } from '../src/data/pages.mjs';
import { site } from '../src/site.mjs';
import { staticCopy } from '../src/app/copy/static.ts';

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
  // The tool pages read the real staging, read-only.
  const env = cleanEnv({ OFP_DATA_DIR: dataDir, OFP_OUT_DIR: outDir, OFP_REPO_DIR: repo.dir, OFP_TOOLS_DIR: join(repoRoot, '.tools'), ...extra });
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
    // The tool pages' production shape follows pages.mjs and site.mjs.
    const tools = pages.filter((p) => p.tool && p.published).map((p) => p.slug);
    expect(out).toContain(`verify-dist: tool pages published: ${tools.join(', ') || 'none'}; counter copy: ${site.goatcounterScript ? 'set' : 'unset'}`);
    expect(existsSync(join(outDir, 'app'))).toBe(tools.length > 0);
    // Positive control for the scoped placeholder rule: the spec's code block holds "[[".
    expect(readFileSync(join(outDir, 'spec/0.0.2/index.html'), 'utf8')).toContain('[[0,0]');
    for (const p of unpublished) expect(existsSync(join(outDir, p.slug, 'index.html'))).toBe(false);
    expect(readFileSync(join(outDir, '_redirects'), 'utf8')).toContain('/spec/ /spec/0.0.2/ 302');
    expect(readFileSync(join(outDir, 'spec/0.0.1/index.html'), 'utf8')).toContain('Superseded by');
    // A privacy part for each published tool page, and none for the others.
    const privacy = readFileSync(join(outDir, 'privacy/index.html'), 'utf8');
    for (const p of pages.filter((q) => q.tool)) expect(privacy.includes(`data-privacy-part="${p.slug}"`)).toBe(p.published);
  },
  300_000,
);

test(
  'preview: unpublished pages built, no analytics, verify-dist passes',
  () => {
    const { outDir, out } = build('preview', { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'feature' });
    expect(out).toContain('verify-dist: preview build');
    expect(out).toContain('GoatCounter expected nowhere');
    expect(readFileSync(join(outDir, '_redirects'), 'utf8')).toContain('/validator /viewer/ 301');
    expect(readFileSync(join(outDir, '_headers'), 'utf8')).toContain('/converters/*\n  Content-Security-Policy: ');
    expect(existsSync(join(outDir, 'app', 'worker.js'))).toBe(true);
    for (const p of unpublished) expect(existsSync(join(outDir, p.slug, 'index.html'))).toBe(true);
    toolPageParts(outDir);
  },
  300_000,
);

/** The tool pages' required parts, found by attribute, each equal to the staged pins. */
function toolPageParts (outDir) {
  const pins = Object.fromEntries(JSON.parse(readFileSync(join(repoRoot, '.tools', 'pins.json'), 'utf8')).map((p) => [p.component, p]));
  const html = (slug) => readFileSync(join(outDir, slug, 'index.html'), 'utf8');
  const parts = (page, name) => [...page.matchAll(new RegExp(`<([a-z]+)[^>]*data-tool-part="${name}"[^>]*>([\\s\\S]*?)</\\1>`, 'g'))].map((m) => m[2]);
  const conv = html('converters');
  const view = html('viewer');
  const list = parts(conv, 'converter-list')[0];
  for (const [name, c] of [['SimpleDraw', 'simpledraw'], ['Gridsnap', 'labs'], ['OpenCalque', 'labs'], ['Sweet Home 3D', 'labs']]) {
    const li = list.match(new RegExp(`<li[^>]*>[^<]*${name}[\\s\\S]*?</li>`))[0];
    expect(li).toContain(staticCopy.preview);
    expect(li).toContain(pins[c].short);
  }
  const options = [...conv.match(/<select[^>]*data-ref="to"[\s\S]*?<\/select>/)[0].matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].filter((m) => m[1]);
  expect(options).toHaveLength(5);
  for (const o of options) expect(o[2].toLowerCase()).toContain(staticCopy.preview.toLowerCase());
  for (const page of [conv, view]) {
    expect(parts(page, 'renderer-version').join('')).toContain(pins.renderer.short);
    for (const name of ['limits', 'privacy-commitment']) expect(parts(page, name).length).toBe(1);
    expect(page).toMatch(/<label[^>]*data-ref="drop"/);
    const banner = page.includes('data-tool-part="unmerged-pin-banner"');
    expect(banner).toBe(Object.values(pins).some((p) => !p.onMain));
    // The only scripts the tool adds are the app's page script, from /app/.
    expect(page).toMatch(/<script type="module" src="\/app\/(converter|viewer)-page\.js"><\/script>/);
  }
  expect(parts(view, 'checks-version').join('')).toContain(pins.spec.short);
  // The viewer has no menu entry; every menu link has text.
  const menu = conv.match(/<nav[^>]*class="site-menu"[\s\S]*?<\/nav>/)[0];
  expect(menu).not.toContain('href="/viewer/"');
  for (const a of menu.matchAll(/<a [^>]*>([^<]*)<\/a>/g)) expect(a[1].trim()).not.toBe('');
  const privacy = html('privacy');
  for (const part of ['converters', 'viewer', 'common']) expect(privacy).toContain(`data-privacy-part="${part}"`);
  // Each page links the other while both are built.
  expect(conv).toContain('href="/viewer/"');
  expect(view).toContain('href="/converters/"');
}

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
