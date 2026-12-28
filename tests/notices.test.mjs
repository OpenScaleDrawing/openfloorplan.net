// The notices cover every bundled npm package, every pinned component and
// every piece of embedded data; the pinned counter's notice once it is set.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { missingNotices } from '../scripts/lib/notices.mjs';
import { embeddedNotices } from '../src/data/embedded-notices.mjs';
import { site } from '../src/site.mjs';
import { repoRoot } from './helpers.mjs';

const text = readFileSync(join(repoRoot, 'THIRD-PARTY-NOTICES.md'), 'utf8');
const manifest = JSON.parse(readFileSync(join(repoRoot, '.tools', 'app', 'manifest.json'), 'utf8'));
const components = JSON.parse(readFileSync(join(repoRoot, '.tools', 'pins.json'), 'utf8')).map((p) => p.component);

test('every bundled npm package, pinned component and embedded datum has its notice', () => {
  expect(manifest.npmPackages.length).toBeGreaterThan(0);
  expect(components).toEqual(['spec', 'renderer', 'simpledraw', 'labs']);
  expect(missingNotices(text, { npm: manifest.npmPackages, components, embedded: embeddedNotices, site })).toEqual([]);
});

test("the pinned counter's notice is required once the counter copy is set, and not before", () => {
  const inputs = { npm: [], components: [], embedded: embeddedNotices };
  const without = text.replace("### GoatCounter's count.js", '');
  expect(without).not.toBe(text);
  expect(missingNotices(without, { ...inputs, site: { goatcounterScript: null } })).toEqual([]);
  expect(missingNotices(without, { ...inputs, site: { goatcounterScript: { path: '/vendor/goatcounter/count.v5.js' } } })).toEqual(["### GoatCounter's count.js"]);
  expect(missingNotices(text, { ...inputs, site: { goatcounterScript: { path: '/vendor/goatcounter/count.v5.js' } } })).toEqual([]);
  // A package with no notice is found.
  expect(missingNotices(text, { ...inputs, npm: ['left-pad'], site: {} })).toEqual(['### `left-pad`']);
});
