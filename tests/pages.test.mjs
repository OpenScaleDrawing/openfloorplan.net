import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildMode } from '../src/data/mode.mjs';
import { pages, reservedSlugs } from '../src/data/pages.mjs';

test('no page slug takes an existing route (Astro would silently drop the page)', () => {
  const clash = pages.filter((p) => reservedSlugs.includes(p.slug));
  expect(clash).toEqual([]);
  expect(new Set(pages.map((p) => p.slug)).size).toBe(pages.length);
  // A page may share a folder with addresses below it, never with an index.
  const owned = pages.filter((p) => ['index.astro', 'index.md', 'index.ts'].some((f) => existsSync(join('src/pages', p.slug, f))));
  expect(owned).toEqual([]);
});

test('build mode is preview only on a positive signal', () => {
  expect(buildMode({})).toBe('production');
  expect(buildMode({ WORKERS_CI: '1' })).toBe('production');
  expect(buildMode({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'deploy' })).toBe('production');
  expect(buildMode({ WORKERS_CI_BRANCH: 'feature' })).toBe('production');
  expect(buildMode({ DEV: 'true', MODE: 'development', NODE_ENV: 'development' })).toBe('production');
  expect(buildMode({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' })).toBe('preview');
  expect(buildMode({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'feature' })).toBe('preview');
});
