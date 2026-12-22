// Positive controls first: each proves a probe the later tests rely on. Then
// "never leaves the browser": the request allowlist, the CSP probes, the
// redirect, the pinned versions on the page, and a run with no counter.
import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SENTINEL, chooseFile, convert, drawingSettled, open, pins, repoRoot, requestLog, testInput, toolsDir, viewSettled } from './lib.mjs';

test.describe.configure({ mode: 'serial' });

const ofp01 = () => testInput('spec', 'examples', '01-single-room.json');
const sdKitchen = () => testInput('simpledraw', 'test', 'fixtures', 'simpledraw', 'samples', '15-kitchen.json');
// Exact: same origin, no query string, and only paths the build wrote: the
// two pages, the favicon, the app's outputs (its manifest) and Astro's files
// (dist/_astro). Only the canary has a query.
const appPaths = new Set(JSON.parse(readFileSync(join(toolsDir, 'app', 'manifest.json'), 'utf8')).outputs.map((o) => `/${o.path}`));
const astroPaths = new Set(readdirSync(join(repoRoot, 'dist', '_astro')).map((f) => `/_astro/${f}`));
const allowed = (url) => {
  const u = new URL(url);
  if (u.origin !== 'http://127.0.0.1:8788' || u.search !== '' || u.hash !== '') return false;
  return ['/converters/', '/viewer/', '/favicon.svg'].includes(u.pathname) || appPaths.has(u.pathname) || astroPaths.has(u.pathname);
};
const isCanary = (r) => new URL(r.url).pathname === '/canary' && new URL(r.url).search === `?${SENTINEL}`;

/** Files whose content, not just their name, carries the sentinel. */
const sdWithSentinel = () => {
  const doc = JSON.parse(sdKitchen().toString());
  doc.name = SENTINEL;
  doc.description = SENTINEL;
  return JSON.stringify(doc);
};
const ofpWithSentinel = () => {
  const doc = JSON.parse(ofp01().toString());
  doc.metadata.name = SENTINEL;
  doc.metadata.description = SENTINEL;
  return JSON.stringify(doc);
};

test('E-0e: with the real headers the page reaches empty, the floor probe raises no violation, and the CSP is applied', async ({ page }) => {
  await open(page, '/converters/');
  expect(await page.evaluate(() => window.__csp)).toEqual([]);
  const blocked = await page.evaluate(async () => { try { await fetch('https://example.com/'); return false; } catch { return true; } });
  expect(blocked).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__csp.map((v) => v.blockedURI))).toContain('https://example.com/');
});

test('E-0c: the Worker spy counts the file\'s worker', async ({ page }) => {
  await open(page, '/viewer/');
  expect(await page.evaluate(() => window.__workers)).toBe(0);
  await chooseFile(page, '01.ofp.json', ofp01());
  await viewSettled(page);
  expect(await page.evaluate(() => window.__workers)).toBe(1);
});

let log;
test('E-0a and E-0b: worker requests reach the log, the canary and a format chunk', async ({ page }) => {
  log = requestLog(page);
  await open(page, '/viewer/');
  const started = page.waitForEvent('worker');
  await chooseFile(page, '01.ofp.json', ofp01());
  const worker = await started;
  await viewSettled(page);
  // After a view job the file's worker is alive.
  expect(new URL(worker.url()).pathname).toBe('/app/worker.js');
  await worker.evaluate((s) => fetch(`/canary?${s}`).catch(() => {}), SENTINEL);
  await expect.poll(() => log.some((r) => r.url.includes(`/canary?${SENTINEL}`))).toBe(true);
  // A format chunk the worker loads.
  await page.goto('/converters/');
  await chooseFile(page, 'kitchen.json', sdKitchen());
  await convert(page, 'ofp');
  await expect.poll(() => log.some((r) => /\/app\/chunks\/simpledraw-[\w-]+\.js$/.test(r.url))).toBe(true);
});

test('E-12: every request is on the allowlist; the sentinel, in file names and content, goes nowhere but the canary', async ({ page }) => {
  expect(log, 'E-0a must run first').toBeTruthy();
  const bad = log.filter((r) => !isCanary(r) && (r.method !== 'GET' || r.body || !allowed(r.url)));
  expect(bad).toEqual([]);
  expect(log.filter((r) => r.url.includes(SENTINEL))).toHaveLength(1);
  // Both pages, with the sentinel in each file's content and name: no request
  // carries it, the address and the title never change.
  const own = requestLog(page);
  await open(page, '/converters/');
  const title = await page.title();
  await chooseFile(page, `${SENTINEL}.json`, sdWithSentinel());
  await convert(page, 'opencalque');
  await drawingSettled(page);
  expect(page.url()).toBe('http://127.0.0.1:8788/converters/');
  expect(await page.title()).toBe(title);
  // The stubbed counter saw one whole event, from the fixed list.
  expect(await page.evaluate(() => window.__events)).toEqual([{ path: 'convert-simpledraw-opencalque-converted', title: 'convert-simpledraw-opencalque-converted', event: true }]);
  await open(page, '/viewer/');
  const viewerTitle = await page.title();
  await chooseFile(page, `${SENTINEL}.ofp.json`, ofpWithSentinel());
  await viewSettled(page);
  await expect(page.locator('[data-ref="drawing"] svg')).toHaveCount(1);
  expect(page.url()).toBe('http://127.0.0.1:8788/viewer/');
  expect(await page.title()).toBe(viewerTitle);
  expect(own.filter((r) => r.url.includes(SENTINEL) || (r.body ?? '').includes(SENTINEL))).toEqual([]);
  expect(own.filter((r) => r.method !== 'GET' || r.body || !allowed(r.url))).toEqual([]);
});

test('E-0d and E-5: the storage probe finds a planted sentinel, and a conversion stores nothing', async ({ page }) => {
  await open(page, '/converters/');
  const probe = () => page.evaluate(async () => ({
    local: localStorage.length, session: sessionStorage.length, idb: (await indexedDB.databases()).map((d) => d.name),
  }));
  await page.evaluate(async (s) => {
    localStorage.setItem(s, s); sessionStorage.setItem(s, s);
    await new Promise((r) => { const q = indexedDB.open(s); q.onsuccess = () => { q.result.close(); r(); }; });
  }, SENTINEL);
  expect(await probe()).toEqual({ local: 1, session: 1, idb: [SENTINEL] });
  await page.evaluate(async (s) => {
    localStorage.clear(); sessionStorage.clear();
    await new Promise((r) => { const q = indexedDB.deleteDatabase(s); q.onsuccess = r; q.onerror = r; });
  }, SENTINEL);
  expect(await probe()).toEqual({ local: 0, session: 0, idb: [] });
  await chooseFile(page, 'kitchen.json', sdKitchen());
  await convert(page, 'sweethome3d');
  await drawingSettled(page);
  expect(await probe()).toEqual({ local: 0, session: 0, idb: [] });
});

test('E-13: the worker cannot post to another host or the counter; the page cannot post to another host', async ({ page }) => {
  await open(page, '/viewer/');
  const started = page.waitForEvent('worker');
  await chooseFile(page, '01.ofp.json', ofp01());
  const worker = await started;
  await viewSettled(page);
  const inWorker = await worker.evaluate(async () => {
    const seen = [];
    self.addEventListener('securitypolicyviolation', (e) => seen.push(e.blockedURI));
    const out = {};
    for (const url of ['https://example.com/x', 'https://openfloorplan.goatcounter.com/count']) {
      try { await fetch(url, { method: 'POST', body: 'x' }); out[url] = 'sent'; } catch { out[url] = 'rejected'; }
    }
    await new Promise((r) => setTimeout(r, 200));
    return { out, seen };
  });
  expect(inWorker.out).toEqual({ 'https://example.com/x': 'rejected', 'https://openfloorplan.goatcounter.com/count': 'rejected' });
  expect(inWorker.seen.some((u) => u.startsWith('https://example.com'))).toBe(true);
  expect(inWorker.seen.some((u) => u.startsWith('https://openfloorplan.goatcounter.com'))).toBe(true);
  const onPage = await page.evaluate(async () => { try { await fetch('https://example.com/y', { method: 'POST', body: 'x' }); return 'sent'; } catch { return 'rejected'; } });
  expect(onPage).toBe('rejected');
  await expect.poll(() => page.evaluate(() => window.__csp.map((v) => v.blockedURI))).toContain('https://example.com/y');
});

test('E-14: /validator/ is a 301 to /viewer/', async ({ request }) => {
  for (const path of ['/validator', '/validator/']) {
    const r = await request.get(path, { maxRedirects: 0 });
    expect(r.status()).toBe(301);
    expect(r.headers().location).toBe('/viewer/');
  }
});

test('E-16: the pinned versions are visible and equal pins.json', async ({ page }) => {
  const p = pins();
  await open(page, '/converters/');
  for (const [key, component] of [['simpledraw', 'simpledraw'], ['opencalque', 'labs'], ['sweethome3d', 'labs']]) {
    const li = page.locator(`[data-tool-part="converter-list"] [data-converter="${key}"]`);
    await expect(li).toBeVisible();
    await expect(li.locator('[data-tool-part="converter-version"]')).toHaveText(p[component].short);
    await expect(li.locator('[data-tool-part="preview-mark"]')).toBeVisible();
  }
  await expect(page.locator('[data-tool-part="renderer-version"] code')).toHaveText(p.renderer.short);
  await expect(page.locator('[data-tool-part="privacy-commitment"]')).toBeVisible();
  // The limits are folded under one line, which opens to them.
  await expect(page.locator('.tool-limits-box > summary')).toBeVisible();
  await expect(page.locator('[data-tool-part="limits"]')).toBeAttached();
  await open(page, '/viewer/');
  await expect(page.locator('[data-tool-part="renderer-version"] code')).toHaveText(p.renderer.short);
  await expect(page.locator('[data-tool-part="privacy-commitment"]')).toBeVisible();
  // The limits are folded under one line, which opens to them.
  await expect(page.locator('.tool-limits-box > summary')).toBeVisible();
  await expect(page.locator('[data-tool-part="limits"]')).toBeAttached();
  await chooseFile(page, '01.ofp.json', ofp01());
  await viewSettled(page);
  await expect(page.locator('[data-tool-part="checks-version"] code')).toHaveText(p.spec.short);
});

test('E-17: a conversion and a view with no counter, as in a Preview, raise no error', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await open(page, '/converters/', { counter: false });
  await chooseFile(page, 'kitchen.json', sdKitchen());
  await convert(page, 'ofp');
  await drawingSettled(page);
  await expect(page.locator('[data-ref="result"]')).toBeVisible();
  await open(page, '/viewer/', { counter: false });
  await chooseFile(page, '01.ofp.json', ofp01());
  await viewSettled(page);
  await expect(page.locator('[data-ref="drawing"] svg')).toHaveCount(1);
  expect(errors).toEqual([]);
});
