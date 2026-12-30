// The app build's own checks: each planted network or storage token fails the
// scan, a token in a comment does not, pinned specifiers stay inside their
// component, and every output gets a role.
import { describe, expect, test } from 'bun:test';
import { join, resolve } from 'node:path';
import { BuildAppError, classifyOutputs, inputCounts, npmPackages, resolveStaged, scanInputs, stagedTargets } from '../scripts/lib/app-build.mjs';

describe('scans', () => {
  const planted = [
    'fetch("/x")', 'new XMLHttpRequest()', 'navigator.sendBeacon("/x")', 'new WebSocket("wss://x")', 'new EventSource("/x")',
    'importScripts("/x")', 'const i = new Image()', 'localStorage.setItem("a", 1)', 'sessionStorage.x = 1', 'indexedDB.open("x")',
    'caches.open("x")', 'document.cookie = "a"', 'navigator.serviceWorker.register("/x")', 'navigator.storage.persist()',
    'import(`/app/x.js?${u}`)', 'import(url)', 'u.search = text', 'u.searchParams.set("a", text)', 'u.searchParams.append("a", text)', 'img.src = `/app/x.png?${data}`', 'const u = "/viewer/?" + data',
  ];
  test.each(planted)('a planted %s fails the scan', (src) => {
    expect(scanInputs([{ path: 'scratch.ts', text: `export const f = () => { ${src} }\n` }]).length).toBeGreaterThan(0);
  });

  test('a token in a comment, or in a JSON file, does not count; clean code passes', () => {
    expect(scanInputs([{ path: 'a.ts', text: '// fetch("x") and localStorage\n/* new WebSocket() */\nexport const a = 1\n' }])).toEqual([]);
    expect(scanInputs([{ path: 'a.mjs', text: 'export const counter = (c) => c?.count?.({ path: "x" })\n' }])).toEqual([]);
    // A comparison is not an assignment.
    expect(scanInputs([{ path: 'a.ts', text: 'export const same = (u) => u.search === "" \n' }])).toEqual([]);
    // A static dynamic import, as code splitting writes it, is not a request built from data.
    expect(scanInputs([{ path: 'a.ts', text: "export const load = () => import('./formats/simpledraw.ts')\n" }])).toEqual([]);
  });
});

describe('staging', () => {
  const t = stagedTargets('/s');
  test('specifiers resolve inside their component', () => {
    expect(resolveStaged(t, 'ofp:simpledraw')).toBe(join('/s', 'simpledraw', 'src', 'index.ts'));
    expect(resolveStaged(t, 'ofp:gridsnap/convert.mjs')).toBe(resolve('/s', 'labs', 'gridsnap', 'src', 'convert.mjs'));
    expect(resolveStaged(t, 'ofp:sweethome3d/read-sh3d.mjs')).toBe(resolve('/s', 'labs', 'sweethome3d', 'src', 'read-sh3d.mjs'));
    expect(resolveStaged(t, 'openfloorplan-spec/schema')).toBe(join('/s', 'spec', 'schema', 'openfloorplan-0.0.1.schema.json'));
    expect(resolveStaged(t, 'ofp:nothing')).toBeUndefined();
    expect(() => resolveStaged(t, 'ofp:simpledraw/../../labs/x.ts')).toThrow(BuildAppError);
  });

  test('input counts by component, and npm packages by folder', () => {
    const c = inputCounts([join('/s', 'spec', 'a'), join('/s', 'labs', 'b'), join('/app', 'x.ts')], '/s', '/app');
    expect(c).toEqual({ spec: 1, renderer: 0, simpledraw: 0, labs: 1, app: 1 });
    expect(npmPackages(['node_modules/ajv/dist/core.js', 'node_modules\\fast-uri\\index.js', 'src/a.ts'])).toEqual(['ajv', 'fast-uri']);
  });

  test('outputs are classified; anything else is unclassified', () => {
    const meta = { outputs: {
      [join('/o', 'app', 'converter-page.js')]: { entryPoint: join('/app', 'converter-page.ts') },
      [join('/o', 'app', 'worker.js')]: { entryPoint: join('/app', 'worker.ts') },
      [join('/o', 'app', 'chunks', 'sd.js')]: { entryPoint: join('/app', 'engine', 'formats', 'simpledraw.ts') },
      [join('/o', 'app', 'chunks', 'c.js')]: {},
      [join('/o', 'app', 'x.js.map')]: {},
    } };
    expect(classifyOutputs(meta, '/o', '/app')).toEqual({
      'app/converter-page.js': 'page', 'app/worker.js': 'worker', 'app/chunks/sd.js': 'format', 'app/chunks/c.js': 'shared', 'app/x.js.map': 'unclassified',
    });
  });
});
