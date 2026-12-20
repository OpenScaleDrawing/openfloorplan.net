// The spec's worked examples on the pages, and the zip bomb.
import { expect, test } from '@playwright/test';
import { deflateRawSync } from 'node:zlib';
import { chooseFile, convert, drawingSettled, open, testInput, viewSettled } from './lib.mjs';

const sample = (n) => testInput('simpledraw', 'test', 'fixtures', 'simpledraw', 'samples', n);

test('E-1: SimpleDraw kitchen to Sweet Home 3D shows Download, the total, both steps and the drawing, in that order', async ({ page }) => {
  await open(page, '/converters/');
  await chooseFile(page, 'kitchen.json', sample('15-kitchen.json'));
  await convert(page, 'sweethome3d');
  await drawingSettled(page);
  const order = ['[data-ref="download"]', '[data-ref="total"]', '[data-step="1"]', '[data-step="2"]', '[data-ref="drawing"] svg'];
  for (const s of order) await expect(page.locator(s)).toBeVisible();
  const ys = [];
  for (const s of order) ys.push(await page.locator(s).evaluate((el) => el.getBoundingClientRect().top + window.scrollY));
  expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  await expect(page.locator('[data-ref="download"]')).toHaveAttribute('download', 'kitchen.sh3d');
});

test('E-7: a 40 MB file is refused on its size, before any worker starts', async ({ page }) => {
  await open(page, '/converters/');
  await chooseFile(page, 'big.json', Buffer.alloc(40_000_000, 32));
  await expect(page.locator('[data-ref="reason"]')).toContainText('20000000');
  await expect(page.locator('[data-ref="error"]')).toBeVisible();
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
  await expect(page.locator('[data-ref="drawing"] svg')).toHaveCount(0);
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
  await expect(page.locator('[data-ref="reason"]')).toContainText('20000000');
});
