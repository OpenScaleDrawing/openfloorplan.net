// At the stated limits: each input states its page and target, a precondition
// that it reaches the path under test, and the one end state it must reach.
// For each, no renderer crash and no main-thread gap over 2 s. The largest
// real files are local and not committed: a missing one is a failure.
// Run in the Chromium desktop project only (playwright.config.mjs).
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { chooseFile, convert, drawingSettled, open, pins, repoRoot, testInput, toolsDir, viewSettled } from './lib.mjs';

// Each row stands alone, with its own timeout: one row's failure or stall
// never skips another. The throttle control is measured once per test
// worker, on its own page, before the first row that needs it.
test.describe.configure({ mode: 'default' });
test.beforeEach(() => test.setTimeout(180_000));

const ws = resolve(repoRoot, '..', '..', '..');
const P = await import(join(toolsDir, 'app-test', 'pipeline.mjs'));

function zipOf (name, data) {
  const packed = deflateRawSync(data);
  const n = Buffer.from(name);
  const c = crc32(data) >>> 0;
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
  local.writeUInt32LE(c, 14); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
  const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(8, 10);
  cd.writeUInt32LE(c, 16); cd.writeUInt32LE(packed.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(n.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + n.length, 12); end.writeUInt32LE(30 + n.length + packed.length, 16);
  return Buffer.concat([local, n, packed, cd, n, end]);
}

const realFile = (rel) => {
  const p = join(ws, rel);
  return existsSync(p) ? readFileSync(p) : undefined;
};
const sdLargest = () => {
  try {
    return execFileSync('git', ['-C', process.env.OFP_CONVERTERS_REPO_DIR || join(ws, 'ofp-converters'), 'cat-file', 'blob', `${pins().simpledraw.commit}:test/fixtures/import/llm-cc-beverley-hills-8-61/expected.json`]);
  } catch { return undefined; }
};

const LARGEST = {
  sweethome3d: ['3-storey-home.sh3d', () => realFile('claude/reference/sweethome3d/saved/3-storey-home.sh3d')],
  simpledraw: ['beverley-hills.json', sdLargest],
  ofp: ['3BedroomHouseWithMezzanine.ofp.json', () => realFile('claude/reports/TASK-016/prototype/out/3BedroomHouseWithMezzanine.json')],
  opencalque: ['3-bedroom-house.opencalque', () => realFile('claude/reports/TASK-012/outreach-pack/gridsnap-to-opencalque/3-bedroom-house.opencalque')],
};

const MAX_ELEMENTS = P.MAX_ELEMENTS;

/** OFP with exactly the element limit: 40% walls, 40% furniture, 20% openings, each within the renderer's per-list cap. */
function atElementLimit () {
  const walls = []; const items = []; const openings = [];
  for (let i = 0; i < MAX_ELEMENTS * 0.4; i++) {
    const x = (i % 200) * 5; const y = Math.floor(i / 200) * 5;
    walls.push({ id: `w${i}`, start: [x, y], end: [x + 4, y], leftWidth: 0.05, rightWidth: 0.05 });
    items.push({ id: `i${i}`, type: 'armchair', position: [x + 2, y + 2], width: 0.8, depth: 0.8 });
    if (i < MAX_ELEMENTS * 0.2) openings.push({ id: `o${i}`, wall: `w${i}`, kind: 'doorway', position: 1, width: 0.8 });
  }
  return { openfloorplan: '0.0.1', walls, items, openings };
}

const ring = (n) => Array.from({ length: n }, (_, i) => [10 * Math.cos((2 * Math.PI * i) / n), 10 * Math.sin((2 * Math.PI * i) / n)]);

const MAX_SD = P.MAX_SIMPLEDRAW_ELEMENTS;

/** A SimpleDraw file at its element limit: connected walls, the converter's costly case, and their points. */
function sdAtElementLimit () {
  const points = []; const lines = [];
  const half = MAX_SD / 2;
  for (let i = 0; i <= half; i++) points.push({ id: `p-${i}`, type: 'point', x: (i % 250) * 0.5, y: Math.floor(i / 250) * 0.5, draft: false });
  for (let i = 0; i < half - 1; i++) {
    if ((i + 1) % 250 === 0) continue;
    lines.push({ id: `l-${i}`, type: 'line', start: `p-${i}`, end: `p-${i + 1}`, draft: false, lineType: 'internalWall', outsideWidth: 0.1 });
  }
  while (points.length + lines.length < MAX_SD) points.push({ id: `p-q${points.length}`, type: 'point', x: 0, y: -1 - points.length * 0.01, draft: false });
  return { name: 'big', description: '', versionDescription: '', width: 200, height: 200, precisionZoomDifference: 1.75, units: 'm', mode: 'floorplan', data: { points, lines } };
}

/** An OFP whose screen SVG is just under the insertion cap, found by measuring. */
function nearCapSvg () {
  const cap = P.MAX_SVG_CHARS;
  const make = (len) => ({ openfloorplan: '0.0.1', labels: Array.from({ length: 10_000 }, (_, i) => ({ id: `l-${i}`, position: [i % 100, Math.floor(i / 100)], size: 0.2, text: 'x'.repeat(len) })) });
  let lo = 1; let hi = 2000;
  for (let k = 0; k < 20; k++) {
    const mid = Math.floor((lo + hi) / 2);
    const r = P.renderFor(make(mid), { hairline: 'non-scaling' });
    const n = r.kind === 'drawn' ? r.svg.length : r.length;
    if (n >= cap * 0.95 && n < cap) return { doc: make(mid), length: n };
    if (n < cap * 0.95) lo = mid; else hi = mid;
  }
  return undefined;
}

/** The viewer's required end state: shown, with the drawing inserted. */
async function expectShown (page) {
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', /^shown-(valid|invalid)$/);
  await expect(page.locator('[data-ref="drawing"] svg')).toHaveCount(1);
}

const results = [];
let bound;

async function measured (page, run) {
  const crashes = [];
  page.on('crash', () => crashes.push(true));
  await page.evaluate(() => window.__resetGap());
  const started = Date.now();
  await run();
  const ms = Date.now() - started;
  const gap = await page.evaluate(() => window.__maxGap);
  expect(crashes).toEqual([]);
  expect(gap, 'main-thread frame gap, with 20% margin under 2 s').toBeLessThanOrEqual(2000 * MARGIN);
  return { ms, gap };
}

/** Whether a 4x CPU throttle reaches the worker, measured once on a page of its own. */
let boundOnce;
async function measureBound (browser) {
  const page = await browser.newPage();
  try {
    await open(page, '/viewer/');
    const started = page.waitForEvent('worker');
    await chooseFile(page, '01.ofp.json', testInput('spec', 'examples', '01-single-room.json'));
    const worker = await started;
    await viewSettled(page);
    const loop = () => worker.evaluate(() => { const t = performance.now(); let x = 0; for (let i = 0; i < 3e7; i++) x += i % 7; return [performance.now() - t, x]; });
    const plain = (await loop())[0];
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const throttled = (await loop())[0];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const b = throttled > plain * 2 ? 'throttled' : 'by hand';
    console.log(`T-E9 throttle control: worker loop ${plain.toFixed(0)} ms plain, ${throttled.toFixed(0)} ms under 4x; bound applied: ${b === 'by hand' ? 'worker time <= 7.5 s (throttle does not reach the worker)' : 'end state under 4x throttle'}`);
    return b;
  } finally {
    await page.close();
  }
}
const ensureBound = async (browser) => { bound = await (boundOnce ??= measureBound(browser)); };

test('throttle control: does a 4x CPU throttle reach the worker?', async ({ browser }) => {
  await ensureBound(browser);
  expect(['throttled', 'by hand']).toContain(bound);
});

async function throttle (page) {
  if (bound !== 'throttled') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
}
// Each at-limit row passes with at least 20% margin under its bound.
const MARGIN = 0.8;
const withinBound = (ms) => {
  if (bound === 'by hand') expect(ms, 'worker time at the hand-applied 4x margin, with 20% margin under 7.5 s').toBeLessThanOrEqual(7_500 * MARGIN);
  // Under a throttle that reaches the worker, the time limit itself, with the same margin.
  else expect(ms, 'time under 4x throttle, with 20% margin under the 30 s limit').toBeLessThanOrEqual(P.TIME_LIMIT_MS * MARGIN);
};

for (const [format, [name, load]] of Object.entries(LARGEST)) {
  const targets = ['ofp', 'simpledraw', 'opencalque', 'sweethome3d'].filter((t) => t !== format);
  for (const to of targets) {
    test(`largest real ${format} file to ${to}: done`, async ({ page, browser }) => {
      await ensureBound(browser);
      const bytes = load();
      expect(bytes, `${name} must exist locally (a missing file is did-not-run)`).toBeTruthy();
      await open(page, '/converters/');
      await throttle(page);
      await chooseFile(page, name, bytes);
      const { ms } = await measured(page, async () => { await convert(page, to, { timeout: 120_000 }); await drawingSettled(page, 120_000); });
      await expect(page.locator('[data-ref="result"]')).toBeVisible();
      withinBound(ms);
      results.push(`largest ${format} -> ${to}: done in ${ms} ms`);
    });
  }
}

test('largest real OFP file on the viewer: shown', async ({ page, browser }) => {
  await ensureBound(browser);
  const bytes = LARGEST.ofp[1]();
  expect(bytes).toBeTruthy();
  await open(page, '/viewer/');
  await throttle(page);
  await chooseFile(page, LARGEST.ofp[0], bytes);
  const { ms } = await measured(page, () => viewSettled(page, 120_000));
  await expectShown(page);
  withinBound(ms);
  results.push(`largest ofp on the viewer: shown in ${ms} ms`);
});

test('a 5,000-point ring: shown on the viewer', async ({ page, browser }) => {
  await ensureBound(browser);
  const doc = { openfloorplan: '0.0.1', areas: [{ id: 'a', polygon: { outer: ring(5_000) } }] };
  expect(P.checkFile(doc).refused).toBeUndefined();
  await open(page, '/viewer/');
  await throttle(page);
  await chooseFile(page, 'ring.ofp.json', JSON.stringify(doc));
  const { ms } = await measured(page, () => viewSettled(page, 120_000));
  await expectShown(page);
  withinBound(ms);
  results.push(`5,000-point ring: shown in ${ms} ms`);
});

test('SimpleDraw at the element limit to OFP, best effort: done', async ({ page, browser }) => {
  await ensureBound(browser);
  const doc = sdAtElementLimit();
  expect(doc.data.points.length + doc.data.lines.length).toBe(MAX_SD);
  await open(page, '/converters/');
  await throttle(page);
  await chooseFile(page, 'big.json', JSON.stringify(doc));
  const { ms } = await measured(page, async () => { await convert(page, 'ofp', { timeout: 120_000 }); await drawingSettled(page, 120_000); });
  await expect(page.locator('[data-ref="result"]')).toBeVisible();
  withinBound(ms);
  results.push(`SimpleDraw ${MAX_SD} elements: done in ${ms} ms`);
});

test('OFP at SimpleDraw\'s element limit to SimpleDraw: done', async ({ page, browser }) => {
  await ensureBound(browser);
  // Plain walls in rows, as a plan's walls are: the SimpleDraw converter's costly case on import.
  const walls = Array.from({ length: MAX_SD }, (_, i) => {
    const x = (i % 100) * 3; const y = Math.floor(i / 100) * 3;
    return { id: `w${i}`, start: [x, y], end: [x + 2.5, y], leftWidth: 0.05, rightWidth: 0.05 };
  });
  const bytes = JSON.stringify({ openfloorplan: '0.0.1', walls });
  await open(page, '/converters/');
  await throttle(page);
  await chooseFile(page, 'walls.ofp.json', bytes);
  const { ms } = await measured(page, async () => { await convert(page, 'simpledraw', { timeout: 150_000 }); await drawingSettled(page, 150_000); });
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', 'done');
  withinBound(ms);
  results.push(`OFP ${MAX_SD} walls to SimpleDraw: done in ${ms} ms`);
});

test('SimpleDraw one element over its limit is refused before conversion, with the size message', async ({ page }) => {
  const doc = sdAtElementLimit();
  doc.data.points.push({ id: 'p-over', type: 'point', x: 0, y: -99, draft: false });
  await open(page, '/converters/');
  await chooseFile(page, 'over.json', JSON.stringify(doc));
  await convert(page, 'ofp');
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', 'refused');
  await expect(page.locator('[data-ref="reason"]')).toContainText((MAX_SD + 1).toLocaleString("en-US"));
  await expect(page.locator('[data-ref="reason"]')).toContainText(MAX_SD.toLocaleString("en-US"));
});

test('OFP padded to 19.9 MB: shown on the viewer', async ({ page, browser }) => {
  await ensureBound(browser);
  const doc = JSON.parse(testInput('spec', 'examples', '01-single-room.json').toString());
  doc.metadata.description = '';
  doc.metadata.description = 'x'.repeat(19_900_000 - JSON.stringify(doc).length);
  const bytes = JSON.stringify(doc);
  expect(bytes.length).toBeGreaterThanOrEqual(19_900_000);
  expect(bytes.length).toBeLessThanOrEqual(20_000_000);
  await open(page, '/viewer/');
  await throttle(page);
  await chooseFile(page, 'padded.ofp.json', bytes);
  const { ms } = await measured(page, () => viewSettled(page, 120_000));
  await expectShown(page);
  withinBound(ms);
  results.push(`OFP padded to 19.9 MB: shown in ${ms} ms`);
});

test('a Sweet Home 3D Home.xml of 19.9 MB, zipped: done to OFP', async ({ page, browser }) => {
  await ensureBound(browser);
  const r = await P.convertFile({ bytes: testInput('spec', 'examples', '01-single-room.json'), name: '01.ofp.json', detection: P.detectFile(new Uint8Array(testInput('spec', 'examples', '01-single-room.json'))), to: 'sweethome3d', pins: {} });
  const xml = Buffer.from(r.bytes).toString('utf8');
  const at = xml.lastIndexOf('</home>');
  const padded = Buffer.from(xml.slice(0, at) + ' '.repeat(19_900_000 - xml.length) + xml.slice(at));
  expect(padded.length).toBeGreaterThan(19_000_000); // precondition: inflation reaches past 19 MB
  expect(padded.length).toBeLessThanOrEqual(20_000_000);
  await open(page, '/converters/');
  await throttle(page);
  await chooseFile(page, 'padded.sh3d', zipOf('Home.xml', padded));
  const { ms } = await measured(page, async () => { await convert(page, 'ofp', { timeout: 120_000 }); await drawingSettled(page, 120_000); });
  await expect(page.locator('[data-ref="result"]')).toBeVisible();
  withinBound(ms);
  results.push(`Home.xml of 19.9 MB: done in ${ms} ms`);
});

test('an SVG just under the insertion cap is inserted on the viewer', async ({ page, browser }) => {
  await ensureBound(browser);
  const near = nearCapSvg();
  expect(near, 'an input whose SVG measures within 5% under the insertion cap').toBeTruthy();
  const bytes = JSON.stringify(near.doc);
  expect(bytes.length).toBeLessThanOrEqual(20_000_000);
  await open(page, '/viewer/');
  await throttle(page);
  await chooseFile(page, 'near-cap.ofp.json', bytes);
  const { ms } = await measured(page, () => viewSettled(page, 120_000));
  await expectShown(page);
  withinBound(ms);
  results.push(`SVG of ${near.length} characters: inserted in ${ms} ms`);
});

// At the element limit the drawing is over the insertion cap: the file is
// still read and checked (the viewer shows its verdict), and converted (the
// converter offers Download), with the drawing withheld under its own message.
test('exactly the element limit across lists: read, checked and converted; the drawing too large to show', async ({ page, browser }) => {
  await ensureBound(browser);
  const doc = atElementLimit();
  expect(Object.values(doc).filter(Array.isArray).reduce((n, l) => n + l.length, 0)).toBe(MAX_ELEMENTS);
  expect(P.checkFile(doc).refused).toBeUndefined();
  const r = P.renderFor(doc, { hairline: 'non-scaling' });
  expect(r.list.groups.limits).toEqual([]); // precondition: every element is drawn
  expect(r.kind).toBe('too-large'); // precondition: the drawing is over the cap
  const bytes = JSON.stringify(doc);
  const message = P.common.tooLargeToShow;
  await open(page, '/viewer/');
  await throttle(page);
  await chooseFile(page, 'limit.ofp.json', bytes);
  const v = await measured(page, () => viewSettled(page, 150_000));
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', 'too-large-to-show');
  await expect(page.locator('[data-ref="verdict"]')).toHaveText(/\S/);
  await expect(page.locator('[data-ref="download-svg"]')).toBeVisible();
  await expect(page.locator('[data-ref="drawing-note"]')).toHaveText(message);
  await expect(page.locator('[data-ref="drawing"] svg')).toHaveCount(0);
  withinBound(v.ms);
  await open(page, '/converters/');
  await throttle(page);
  await chooseFile(page, 'limit.ofp.json', bytes);
  const c = await measured(page, async () => { await convert(page, 'opencalque', { timeout: 150_000 }); await drawingSettled(page, 150_000); });
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-state', 'done');
  await expect(page.locator('[data-tool]')).toHaveAttribute('data-drawing', 'too-large');
  await expect(page.locator('[data-ref="download"]')).toBeVisible();
  await expect(page.locator('[data-ref="download"]')).toHaveAttribute('href', /^blob:/);
  await expect(page.locator('[data-ref="drawing-note"]')).toHaveText(message);
  withinBound(c.ms);
  results.push(`${MAX_ELEMENTS} elements: viewer too large to show in ${v.ms} ms, to OpenCalque done (drawing too large) in ${c.ms} ms`);
});

test.afterAll(() => { for (const r of results) console.log(`T-E9: ${r}`); });
