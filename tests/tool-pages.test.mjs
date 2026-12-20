// The tool pages' routes and components, read as source.
import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pages, reservedSlugs } from '../src/data/pages.mjs';
import { repoRoot } from './helpers.mjs';

test('every tool page goes through the [page] route', () => {
  const tools = pages.filter((p) => p.tool);
  expect(tools.map((p) => [p.slug, p.tool])).toEqual([['converters', 'converter'], ['viewer', 'viewer']]);
  for (const p of tools) expect(existsSync(join(repoRoot, 'src', 'pages', p.slug))).toBe(false);
  const route = readFileSync(join(repoRoot, 'src', 'pages', '[page]', 'index.astro'), 'utf8');
  expect(route).toContain("page.tool === 'converter' && <ConverterTool />");
  expect(route).toContain("page.tool === 'viewer' && <ViewerTool />");
});

test('the viewer has no menu entry; validator, app and vendor are reserved', () => {
  expect(pages.find((p) => p.slug === 'viewer').nav).toBeUndefined();
  for (const s of ['validator', 'app', 'vendor']) expect(reservedSlugs).toContain(s);
  const base = readFileSync(join(repoRoot, 'src', 'layouts', 'Base.astro'), 'utf8');
  expect(base).toContain('builtPages().filter((p) => p.nav)');
});

test('the tool components carry no script but the app page script, inline, from /app/', () => {
  for (const [file, entry] of [['ConverterTool.astro', 'converter'], ['ViewerTool.astro', 'viewer']]) {
    const src = readFileSync(join(repoRoot, 'src', 'components', file), 'utf8');
    const scripts = src.match(/<script\b[^>]*>[\s\S]*?<\/script>/g) ?? [];
    expect(scripts).toEqual([`<script type="module" is:inline src={manifest.entries.${entry}}></script>`]);
  }
  expect(readFileSync(join(repoRoot, 'src', 'components', 'ToolParts.astro'), 'utf8')).not.toMatch(/<script\b/);
  // The manifest's page entries are under /app/.
  const m = JSON.parse(readFileSync(join(repoRoot, '.tools', 'app', 'manifest.json'), 'utf8'));
  for (const k of ['converter', 'viewer', 'worker']) expect(m.entries[k]).toMatch(/^\/app\/[\w-]+\.js$/);
});
