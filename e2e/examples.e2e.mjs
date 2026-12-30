// The spec's worked examples on the pages, and the zip bomb.
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { chooseFile, convert, instrument, open, testInput, toolsDir, viewSettled } from './lib.mjs';

const P = await import(join(toolsDir, 'app-test', 'pipeline.mjs'));
const C = P.converterCopy;
const V = P.viewerCopy;

const sample = (n) => testInput('simpledraw', 'test', 'fixtures', 'simpledraw', 'samples', n);

test('E-1: SimpleDraw kitchen to Sweet Home 3D shows success with Download, the total, and both steps, in that order', async ({ page }) => {
  await open(page, '/converters/');
  await chooseFile(page, 'kitchen.json', sample('15-kitchen.json'));
  await convert(page, 'sweethome3d');
  const order = ['.tool-success', '[data-ref="total"]', '[data-step="1"]', '[data-step="2"]'];
  await expect(page.locator('.tool-success [data-ref="download"]')).toBeVisible();
  await expect(page.locator('[data-ref="done-name"]')).toHaveText(C.readyName('kitchen.sh3d'));
  // Something was left out, so the preview's note on errors shows.
  await expect(page.locator('[data-ref="preview-errors"]')).toBeVisible();
  for (const s of order) await expect(page.locator(s)).toBeVisible();
  const ys = [];
  for (const s of order) ys.push(await page.locator(s).evaluate((el) => el.getBoundingClientRect().top + window.scrollY));
  expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  await expect(page.locator('[data-ref="download"]')).toHaveAttribute('download', 'kitchen.sh3d');
  // Each step is one closed line; opened, step 2 links what the converter loses.
  for (const step of ['1', '2']) {
    await expect(page.locator(`[data-step="${step}"]`)).not.toHaveAttribute('open', '');
    await expect(page.locator(`[data-step="${step}"] [data-ref="step-count"]`)).toBeVisible();
    await page.locator(`[data-step="${step}"] > summary`).click();
  }
  await expect(page.locator('[data-step="2"] a[data-losses]')).toBeVisible();
  // Each kind is its own closed line, with its count, under which the converter's headings sit.
  for (const step of ['1', '2']) {
    const kinds = page.locator(`[data-step="${step}"] details[data-kind]`);
    expect(await kinds.count()).toBeGreaterThan(0);
    await expect(kinds.first()).not.toHaveAttribute('open', '');
    await expect(kinds.first().locator('> summary h4')).toHaveText(/\(\d[\d,]* items?\)$/);
    expect(await page.locator(`[data-step="${step}"] > section > h5`).count()).toBe(0);
  }
  // "What's this?" opens the key at its term.
  await page.locator('[data-step="1"] details[data-kind] > summary a[data-key]').first().click();
  await expect(page.locator('.tool-key')).toHaveAttribute('open', '');
});

test('a chosen file is drawn small before converting, as an image, with a link to open it full size', async ({ page }) => {
  await open(page, '/converters/');
  await chooseFile(page, 'kitchen.json', sample('15-kitchen.json'));
  await expect(page.locator('[data-ref="drop-file"]')).toHaveText('kitchen.json: a SimpleDraw file');
  const img = page.locator('[data-ref="preview-image"]');
  await expect(img).toBeVisible({ timeout: 30_000 });
  await expect(img).toHaveAttribute('src', /^data:image\/svg\+xml/);
  expect(await img.evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('[data-ref="preview-open"]')).toHaveAttribute('href', /^blob:/);
  // Converting keeps the preview and adds no drawing of its own.
  await convert(page, 'sweethome3d');
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', 'done');
  await expect(page.locator('[data-tool="converter"] svg')).toHaveCount(0);
});

test('a new file never leaves an old target chosen: the picker follows the state', async ({ page }) => {
  await open(page, '/converters/');
  await chooseFile(page, 'kitchen.json', sample('15-kitchen.json'));
  await convert(page, 'sweethome3d');
  await chooseFile(page, 'plan.ofp.json', testInput('spec', 'examples', '01-single-room.json'));
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', 'read');
  // No target shows, so choosing Sweet Home 3D again is a change the page sees.
  await expect(page.locator('[data-ref="to"]')).toHaveValue('');
  await expect(page.locator('[data-ref="convert"]')).toBeDisabled();
  expect(await page.locator('[data-ref="to"]').evaluate((s) => s.selectedOptions[0]?.disabled ?? false)).toBe(true);
  // And a SimpleDraw file after a SimpleDraw target shows no disabled choice as chosen.
  await page.selectOption('[data-ref="to"]', 'simpledraw');
  await chooseFile(page, 'kitchen.json', sample('15-kitchen.json'));
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', 'read');
  await expect(page.locator('[data-ref="to"]')).toHaveValue('');
});

test('Download SVG has its own Cancel beside it; focus stays with the download', async ({ page }) => {
  await open(page, '/viewer/');
  await chooseFile(page, '01.ofp.json', testInput('spec', 'examples', '01-single-room.json'));
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', /^shown-/);
  // Hold the download job: the worker never answers it.
  await page.evaluate(() => {
    const real = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (m, t) { if (m && m.type === 'svg-download') return; return real.call(this, m, t); };
  });
  await page.click('[data-ref="download-svg"]');
  await expect(page.locator('[data-ref="download-cancel"]')).toBeVisible();
  await expect(page.locator('[data-ref="download-cancel"]')).toBeFocused();
  await expect(page.locator('[data-ref="cancel"]')).toBeHidden();
  await page.click('[data-ref="download-cancel"]');
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', /^shown-/);
  await expect(page.locator('[data-ref="drawing"] svg')).toHaveCount(1);
  await expect(page.locator('[data-ref="live"]')).toHaveText(V.couldNotPrepare);
  await expect(page.locator('[data-ref="download-svg"]')).toBeFocused();
});

test('after a result, Convert waits for a new target; converting again gives a working Download', async ({ page }) => {
  await open(page, '/converters/');
  await chooseFile(page, 'kitchen.json', sample('15-kitchen.json'));
  await convert(page, 'sweethome3d');
  await expect(page.locator('[data-ref="convert"]')).toBeDisabled();
  await page.selectOption('[data-ref="to"]', 'opencalque');
  await expect(page.locator('[data-ref="convert"]')).toBeEnabled();
  await page.click('[data-ref="convert"]');
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', 'done');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-ref="download"]')]);
  expect(download.suggestedFilename()).toBe('kitchen.opencalque');
  const text = (await readFile(await download.path())).toString();
  expect(JSON.parse(text).format).toBe('opencalque');
});

// On a slow connection the picker shows, and works, before the page's script.
for (const [path, script, ready] of [['/converters/', 'converter-page.js', 'read'], ['/viewer/', 'viewer-page.js', 'shown-valid']]) {
  test(`a file chosen before the page's script has loaded is read once it has: ${path}`, async ({ page }) => {
    let release;
    const held = new Promise((r) => { release = r; });
    await page.route(`**/app/${script}`, async (route) => { await held; await route.continue(); });
    await instrument(page);
    await page.goto(path, { waitUntil: 'commit' });
    await chooseFile(page, 'plan.ofp.json', testInput('spec', 'examples', '01-single-room.json'));
    const tool = page.locator('[data-tool]');
    expect(await tool.getAttribute('data-state')).toBeNull(); // the script has not run
    release();
    await expect(tool).toHaveAttribute('data-state', ready, { timeout: 15_000 });
    await expect(page.locator('[data-ref="drop-file"]')).toContainText('plan.ofp.json');
  });
}

test('hidden parts stay hidden: the zoom row before a drawing, the drop zone in a browser it cannot run in', async ({ page, browser }) => {
  await open(page, '/viewer/');
  await expect(page.locator('[data-ref="zoom"]')).toBeHidden();
  const old = await browser.newPage();
  // A Worker that does not know module workers: it never reads the options' type.
  await old.addInitScript(() => { window.Worker = function () { throw new SyntaxError('no'); }; });
  for (const path of ['/converters/', '/viewer/']) {
    await old.goto(path);
    await expect(old.locator('[data-ref="unsupported"]')).toBeVisible();
    await expect(old.locator('[data-ref="drop"]')).toBeHidden();
  }
  await expect(old.locator('[data-ref="unsupported"]')).toContainText('viewer');
  await old.close();
});

test('a conversion that fails at step 2 says so, naming that step', async ({ page }) => {
  const walls = Array.from({ length: P.MAX_SIMPLEDRAW_ELEMENTS + 1 }, (_, i) => ({ id: `w${i}`, start: [i, 0], end: [i, 1], leftWidth: 0.05, rightWidth: 0.05 }));
  const ofp = new TextEncoder().encode(JSON.stringify({ openfloorplan: '0.0.1', walls }));
  const sh = await P.convertFile({ bytes: ofp, name: 'w.ofp.json', detection: P.detectFile(ofp), to: 'sweethome3d', pins: {} });
  await open(page, '/converters/');
  await chooseFile(page, 'walls.sh3d', Buffer.from(sh.bytes));
  await convert(page, 'simpledraw');
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', 'refused');
  await expect(page.locator('[data-ref="failed-step"]')).toHaveText(C.failedAt(2, 2, 'Open Floor Plan', 'SimpleDraw'));
});

test('a file in no format the page reads says so under the drop box, naming the formats it reads', async ({ page }) => {
  await open(page, '/converters/');
  await chooseFile(page, 'plan.pdf', Buffer.from('%PDF-1.7\n%âãÏÓ\n1 0 obj << >> endobj\n'));
  const msg = page.locator('[data-ref="drop-error"]');
  await expect(msg).toBeVisible();
  await expect(msg).toHaveText(P.common.noneOfTheFormats);
  for (const name of ['Open Floor Plan', 'SimpleDraw', 'Gridsnap', 'OpenCalque', 'Sweet Home 3D']) await expect(msg).toContainText(name);
  await expect(page.locator('[data-ref="drop-file"]')).toHaveText('plan.pdf');
  await expect(page.locator('[data-ref="to"]')).toBeDisabled();
});

test('E-7: a 40 MB file is refused on its size, before any worker starts', async ({ page }) => {
  await open(page, '/converters/');
  await chooseFile(page, 'big.json', Buffer.alloc(40_000_000, 32));
  // A file the page can't read is said right under the drop box.
  await expect(page.locator('[data-ref="drop-error"]')).toContainText('20 MB');
  expect(await page.evaluate(() => window.__workers)).toBe(0);
});

test('E-8: a two-level plan on the viewer: Fit, zoom about the centre, Download SVG', async ({ page }) => {
  const doc = JSON.parse(testInput('spec', 'examples', '03-two-level-house.json').toString());
  doc.views = [{ id: 'v', rules: [{ elementType: 'openings', visible: false }] }];
  doc.defaultView = 'v';
  await open(page, '/viewer/');
  await chooseFile(page, '03-two-levels.ofp.json', JSON.stringify(doc));
  await viewSettled(page);
  const box = page.locator('[data-ref="drawing"]');
  const svg = box.locator('svg');
  await expect(svg).toHaveCount(1);
  await page.click('[data-zoom="fit"]');
  const fit = await box.evaluate((b) => ({ client: b.clientWidth, svg: b.querySelector('svg').getBoundingClientRect().width }));
  expect(Math.abs(fit.svg - fit.client)).toBeLessThanOrEqual(1);
  // The drawing point under the box's centre, in pixels from the drawing's left and top.
  const centre = () => box.evaluate((b) => {
    const r = b.getBoundingClientRect(); const s = b.querySelector('svg').getBoundingClientRect();
    return { x: (r.left + b.clientWidth / 2 - s.left) / s.width, y: (r.top + b.clientHeight / 2 - s.top) / s.height, w: s.width, h: s.height, boxH: b.clientHeight };
  });
  const before = await centre();
  await page.click('[data-zoom="in"]');
  const after = await centre();
  expect(after.w).toBeCloseTo(before.w * 1.5, 0);
  // Scroll positions are whole pixels, so "within 1 px" allows for float error.
  const PX = 1 + 1e-9;
  expect(Math.abs(after.x - before.x) * after.w).toBeLessThanOrEqual(PX);
  // Vertically the box grows with the drawing up to its maximum; the centre holds only while it does not.
  if (after.boxH === before.boxH) expect(Math.abs(after.y - before.y) * after.h).toBeLessThanOrEqual(PX);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-ref="download-svg"]')]);
  expect(download.suggestedFilename()).toBe('03-two-levels.svg');
});

test('E-10: a SimpleDraw file on the viewer names its format and links the converter page, with no drawing', async ({ page }) => {
  await open(page, '/viewer/');
  await chooseFile(page, 'kitchen.json', sample('15-kitchen.json'));
  await expect(page.locator('[data-ref="converter-link"] a')).toBeVisible();
  await expect(page.locator('[data-ref="report-link"]')).toBeHidden();
  expect(await page.evaluate(() => window.__events)).toEqual([{ path: 'view-rejected', title: 'view-rejected', event: true }]);
});

test('a Sweet Home 3D zip that unpacks past the limit stops quickly, with the size message', async ({ page }) => {
  const home = Buffer.alloc(30_000_000, 32);
  const packed = deflateRawSync(home);
  const name = Buffer.from('Home.xml');
  const crc = (await import('node:zlib')).crc32(home) >>> 0;
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(home.length, 22); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc, 16); central.writeUInt32LE(packed.length, 20); central.writeUInt32LE(home.length, 24); central.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + name.length, 12); end.writeUInt32LE(30 + name.length + packed.length, 16);
  const zip = Buffer.concat([local, name, packed, central, name, end]);
  expect(zip.length).toBeLessThan(20_000_000);
  await open(page, '/converters/');
  await chooseFile(page, 'bomb.sh3d', zip);
  await expect(page.locator('[data-ref="to"]')).toBeEnabled();
  const started = Date.now();
  await convert(page, 'ofp');
  expect(Date.now() - started).toBeLessThan(10_000);
  await expect(page.locator('[data-ref="reason"]')).toContainText('20 MB');
});
