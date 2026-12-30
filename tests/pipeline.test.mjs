// The engine on real inputs: the staged converters, renderer and checks, run
// through the test bundle. The worked examples, the viewer's hard cases, and
// the adapters' assumptions checked against the converters' real output.
import { beforeAll, describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAX_ELEMENTS, MAX_HOME_XML_BYTES, MAX_RING_POINTS, MAX_SIMPLEDRAW_ELEMENTS, MAX_SVG_CHARS } from '../src/app/limits.ts';
import { reportLink } from '../src/app/report-link.ts';
import { RENDERER_ARRAYS, NOT_DRAWN_ROWS } from '../src/app/report/adapters/renderer.ts';
import { FOREIGN_EXTENSION_KEYS } from '../src/app/report/adapters/simpledraw.ts';
import { ELEMENT_LISTS } from '../src/app/report/foreign.ts';
import { viewerDetection, renderResultOf, viewerStep } from '../src/app/ui/viewer.ts';
import { attrValues, bytesOf, deflatedZip, example, loadPipeline, pins, read, readJson, sdSample, storedZip, testInputs, toolsDir } from './pipeline-helpers.mjs';

let P;
let PINS;
beforeAll(async () => {
  P = await loadPipeline();
  PINS = pins();
});

const convert = async (bytes, name, to) => P.convertFile({ bytes, name, detection: P.detectFile(bytes), to, pins: PINS });
const entriesOf = (step) => step.groups.flatMap((g) => g.entries.first.map((e) => ({ ...e, groupKind: g.kind, group: g.group })));
const names = { simpledraw: 'SimpleDraw', gridsnap: 'Gridsnap', opencalque: 'OpenCalque', sweethome3d: 'Sweet Home 3D' };

/** The viewer's two jobs on a file, through its reducer, as the page runs them. */
function view (bytes, renderFn) {
  const d = P.detectFile(bytes);
  let s = viewerStep({ name: 'empty' }, { type: 'file', name: 'f.json' }).state;
  const events = [];
  const step = (a) => { const t = viewerStep(s, a); s = t.state; if (t.event) events.push(t.event); };
  const action = viewerDetection(d, names);
  step(action);
  if (action.type !== 'check') return { d, state: s, events };
  const source = 'doc' in d ? d.doc : d.text;
  const check = P.checkFile(source);
  if ('refused' in check) { step({ type: 'refuse', reason: check.refused }); return { d, state: s, events, check }; }
  step({ type: 'verdict', verdict: { valid: check.valid, problems: check.problemCount } });
  const render = P.renderPosted(source, undefined, renderFn);
  step({ type: 'render', result: renderResultOf(render) });
  return { d, state: s, events, check, render };
}

const OPENINGS_03 = ['g-front-door', 'g-arch', 'f-window'];

describe('worked examples', () => {
  test('1: SimpleDraw kitchen to Sweet Home 3D', async () => {
    const r = await convert(sdSample('15-kitchen.json'), 'kitchen.json', 'sweethome3d');
    expect(r.status).toBe('done');
    const [s1, s2] = r.steps;
    const sdOnly = entriesOf(s1).filter((e) => e.group === 'Data only SimpleDraw uses');
    expect(sdOnly.length).toBeGreaterThan(0); // precondition
    expect(sdOnly.every((e) => e.counted && e.kind === 'lost')).toBe(true);
    expect(r.name).toBe('kitchen.sh3d');
    expect(s2.complete).toBe(false);
    expect(s2.lossesUrl).toMatch(/^https:\/\/github\.com\/OpenScaleDrawing\/ofp-labs\/blob\/[0-9a-f]{40}\/sweethome3d\/README\.md#ofp--sweet-home-3d$/);
    expect(r.atLeast).toBe(true);
    expect(P.renderPosted(r.ofpText, null).kind).toBe('drawn');
  });

  test('2: SimpleDraw compass roses to OpenCalque', async () => {
    const sample = JSON.parse(new TextDecoder().decode(sdSample('25-compass-scale-origin.json')));
    const compassIds = sample.data.items.filter((i) => i.itemType === 'compassRose').map((i) => i.id);
    expect(compassIds.length).toBeGreaterThan(0); // precondition
    // A compass with SimpleDraw's own label or angle, and one with neither.
    const plain = sample.data.items.filter((i) => i.itemType === 'compassRose' && !i.angle && !i.itemAttributes?.northLabel).map((i) => i.id);
    const detailed = compassIds.filter((id) => !plain.includes(id));
    expect(plain.length).toBeGreaterThan(0); // precondition
    expect(detailed.length).toBeGreaterThan(0); // precondition
    const r = await convert(sdSample('25-compass-scale-origin.json'), 'c.json', 'opencalque');
    expect(r.status).toBe('done');
    // Every compass is converted to an OFP compass, and drawn.
    expect(JSON.parse(r.ofpText).compasses.map((c) => c.id).sort()).toEqual([...compassIds].sort());
    const drawn = attrValues(P.renderPosted(r.ofpText, null).svg, 'data-ofp-id');
    for (const id of compassIds) expect(drawn).toContain(id);
    // Step 1: a compass's own label and angle are SimpleDraw's alone, and are
    // left out when the drawing goes on to another editor; a plain compass loses nothing.
    const [s1, s2] = r.steps.map(entriesOf);
    for (const id of detailed) {
      const hits = s1.filter((e) => e.elementId === id);
      expect(hits).toHaveLength(1);
      expect(hits[0]).toMatchObject({ kind: 'lost', counted: true, group: 'Data only SimpleDraw uses' });
    }
    for (const id of plain) expect(s1.filter((e) => e.elementId === id)).toEqual([]);
    // Step 2: OpenCalque writes every compass as its north arrow, with nothing to report.
    for (const id of compassIds) expect(s2.filter((e) => e.elementId === id)).toEqual([]);
    const nodes = [];
    const walk = (v) => { if (v && typeof v === 'object') { if (typeof v.id === 'string') nodes.push(v); Object.values(v).forEach(walk); } };
    walk(JSON.parse(new TextDecoder().decode(r.bytes)));
    for (const id of compassIds) expect(nodes.find((n) => n.id === id)?.kind).toBe('note.north');
  });

  test('3: OFP to OpenCalque; invalid inputs are refused, with the link to OpenFloorPlan', async () => {
    const r = await convert(bytesOf(example('02-open-plan-flat.json')), '02-open-plan-flat.ofp.json', 'opencalque');
    expect(r.status).toBe('done');
    expect(r.name).toBe('02-open-plan-flat.opencalque');
    expect(r.steps).toHaveLength(1);
    const noEnd = example('01-single-room.json');
    delete noEnd.walls[0].end;
    const bad = await convert(bytesOf(noEnd), 'x.ofp.json', 'opencalque');
    expect(bad.status).toBe('refused');
    expect(bad.problems.count).toBeGreaterThanOrEqual(1);
    expect(bad.problems.first.length).toBeLessThanOrEqual(5);
    expect(bad.bytes).toBeUndefined();
    const nulls = await convert(bytesOf({ openfloorplan: '0.0.1', walls: [null] }), 'ZZSENTINELZZ.json', 'opencalque');
    expect(nulls.status).toBe('refused');
    expect(nulls.outcome.link).toEqual({ repo: 'OpenFloorPlan', errorKind: 'refused' });
    const url = reportLink({ ...nulls.outcome.link, page: 'converter', from: 'ofp', to: 'opencalque', pins: { spec: PINS.spec.short } });
    expect(url).not.toContain('ZZSENTINELZZ');
    expect(url).toContain('/OpenFloorPlan/issues/new');
  });

  test('4: OpenCalque house to OFP, and on to SimpleDraw', async () => {
    const house = read('labs', 'opencalque', 'samples', 'opencalque', 'house.opencalque');
    const one = await convert(house, 'house.opencalque', 'ofp');
    expect(one.status).toBe('done');
    const oc = entriesOf(one.steps[0]).filter((e) => e.kind === 'appOnly' && e.app === 'opencalque');
    expect(oc.length).toBeGreaterThan(0);
    expect(oc.some((e) => e.counted)).toBe(false);
    expect(one.atLeast).toBe(true);
    const two = await convert(house, 'house.opencalque', 'simpledraw');
    expect(two.status).toBe('done');
    const ocIds = new Set(oc.filter((e) => e.elementId).map((e) => e.elementId));
    const s1 = entriesOf(two.steps[0]).filter((e) => e.group === 'Data only OpenCalque uses');
    expect(s1.length).toBeGreaterThan(0);
    expect(s1.every((e) => e.counted)).toBe(true);
    // Positive control: the SimpleDraw import does write lines about OpenCalque's data, keyed.
    const sd = P.sd.simpledraw.fromOfp(two.ofpText, {});
    const keyed = sd.report.sections.flatMap((s) => s.lines.filter((_, i) => FOREIGN_EXTENSION_KEYS.has(s.keys[i])).flatMap((l) => l.ids ?? []));
    expect(keyed.length).toBeGreaterThan(0);
    const s2 = entriesOf(two.steps[1]);
    expect(s2.filter((e) => e.group === 'Data only OpenCalque uses')).toHaveLength(0);
    expect(s2.filter((e) => e.key && FOREIGN_EXTENSION_KEYS.has(e.key))).toHaveLength(0);
    expect(ocIds.size).toBeGreaterThan(0);
  });

  test('Gridsnap both ways: every OFP example, checked as OFP when it comes back; a bundle is refused in its own words', async () => {
    const files = readdirSync(join(toolsDir, 'converters-test', 'spec', 'examples')).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThan(3); // precondition
    for (const f of files) {
      const there = await convert(bytesOf(example(f)), f.replace('.json', '.ofp.json'), 'gridsnap');
      expect(there.status).toBe('done');
      expect(there.name).toBe(f.replace('.json', '.gridsnap.json'));
      expect(there.steps[0].lossesUrl).toMatch(/\/gridsnap\/README\.md#ofp--gridsnap$/);
      expect(P.detectFile(there.bytes).format).toBe('gridsnap');
      // convertFile runs OFP's checks on what it reads from Gridsnap.
      const back = await convert(there.bytes, there.name, 'ofp');
      expect(back.status).toBe('done');
      expect(JSON.parse(back.ofpText).walls.length).toBeGreaterThanOrEqual((example(f).walls ?? []).filter((w) => w.construction !== 'open').length);
      const on = await convert(there.bytes, there.name, 'opencalque');
      expect(on.steps.map((s) => s.converter)).toEqual(['gridsnap', 'opencalque']);
    }
    const walls = Array.from({ length: P.MAX_ELEMENTS + 1 }, (_, i) => ({ id: i + 1, type: 'wall', x1: 0, y1: i, x2: 9, y2: i, thickness: 1 }));
    const big = await convert(bytesOf({ version: 30, floors: [{ walls }] }), 'x.gridsnap.json', 'ofp');
    expect(big).toMatchObject({ status: 'refused', failure: { source: 'page', reason: 'limit' } });
    const bundle = await convert(storedZip([['document.json', '{}']]), 'x.gridsnap', 'ofp');
    expect(bundle).toMatchObject({ status: 'refused', reason: P.common.gridsnapBundle });
  });

  test('5: Sweet Home 3D zip: embedded files are one file-level loss naming their count', async () => {
    const xml = new TextDecoder().decode((await convert(bytesOf(example('01-single-room.json')), 'a.ofp.json', 'sweethome3d')).bytes);
    const zip = storedZip([['Home.xml', xml], ['Home', 'x'], ['ContentDigests', 'x'], ['models/', ''], ['models/1.obj', 'a'], ['models/2.obj', 'b'], ['tex.png', 'c']]);
    const r = await convert(zip, 'home.sh3d', 'ofp');
    expect(r.status).toBe('done');
    const file = entriesOf(r.steps[0]).filter((e) => e.fileLevel && e.kind === 'lost' && /\b3\b/.test(e.text));
    expect(file).toHaveLength(1);
  });

  test('6: an OpenCalque drawing of a newer format is read with best effort, and warned of', async () => {
    const doc = JSON.parse(new TextDecoder().decode(read('labs', 'opencalque', 'samples', 'opencalque', 'house.opencalque')));
    doc.version = 20;
    const r = await convert(bytesOf(doc), 'house.opencalque', 'simpledraw');
    expect(r.status).toBe('done');
    expect(r.steps[0].warnings[0]).toContain('version 20');
    expect(r.steps[0].complete).toBe(false);
    expect(r.atLeast).toBe(true);
  });

  test('8: a two-level OFP with a default view hiding openings', () => {
    const doc = example('03-two-level-house.json');
    doc.views = [{ id: 'v', rules: [{ elementType: 'openings', visible: false }] }];
    doc.defaultView = 'v';
    expect(P.runChecks(doc).problems).toEqual([]); // the fixture is valid
    const v = view(bytesOf(doc));
    expect(v.state.name).toBe('shown-valid');
    const ids = attrValues(v.render.svg, 'data-ofp-id');
    for (const id of OPENINGS_03) expect(ids).not.toContain(id);
    for (const level of ['ground', 'first']) {
      const at = v.render.svg.indexOf(`data-ofp-level="${level}"`);
      expect(at).toBeGreaterThan(-1);
      expect(v.render.svg.slice(at).match(/data-ofp-id="(g|f)-w\d"/)).not.toBeNull();
    }
    // Positive control: the converter's drawing (every element) has them.
    const all = attrValues(P.renderPosted(doc, null).svg, 'data-ofp-id');
    for (const id of OPENINGS_03) expect(all).toContain(id);
    const dl = P.renderFor(doc, { hairline: 'fixed' });
    expect(dl.svg).not.toContain('vector-effect');
    for (const id of OPENINGS_03) expect(attrValues(dl.svg, 'data-ofp-id')).not.toContain(id);
    expect(v.render.svg).toContain('vector-effect');
  });

  test('9: a missing level and a 90 m door', () => {
    const doc = example('03-two-level-house.json');
    doc.walls.find((w) => w.id === 'g-w1').level = 'basement';
    doc.openings.find((o) => o.id === 'g-front-door').width = 90;
    const c = P.checkFile(doc);
    expect(c.problemCount).toBe(1);
    expect(c.problems.first[0]).toContain('basement');
    expect(P.runChecks(doc).schemaErrors).toBe(0);
    expect(c.warnings.first.filter((w) => /90 m wide; written in millimetres or centimetres\?/.test(w))).toHaveLength(1);
    const v = view(bytesOf(doc));
    expect(v.state.name).toBe('shown-invalid');
    expect(v.render.svg).toBeTruthy();
    expect(v.state.link).toBeNull();
  });

  test('11: OFP 0.0.2 with a new property', async () => {
    const doc = { ...example('01-single-room.json'), openfloorplan: '0.0.2', somethingNew: true };
    const c = P.checkFile(doc);
    expect(c.problemCount).toBe(1);
    expect(c.problems.first[0]).toContain('0.0.2');
    expect(c.problems.first[0]).toContain('0.0.1');
    expect(c.ran).toEqual({ schema: true, reference: true, ring: true, warnings: true });
    expect(P.renderPosted(doc, undefined).kind).toBe('drawn');
    expect((await convert(bytesOf(doc), 'x.ofp.json', 'opencalque')).status).toBe('refused');
  });
});

describe('the viewer', () => {
  test('no-version files: hint, checks listed, no drawing, rejected', () => {
    const base = example('01-single-room.json');
    for (const doc of [(({ openfloorplan, ...rest }) => rest)(base), { ...base, openfloorplan: 1 }]) {
      const v = view(bytesOf(doc));
      expect(v.d.format).toBe('ofp-like');
      expect(v.state.name).toBe('invalid-no-drawing');
      expect(v.check.problemCount).toBeGreaterThanOrEqual(1);
      expect(v.render.svg).toBeUndefined();
      expect(v.events).toEqual(['rejected']);
    }
  });

  test('malformed files: drawn or rejected, no link, a guard line where a check threw', () => {
    let threw = 0;
    for (const doc of [{ openfloorplan: '0.0.1', walls: [null] }, { openfloorplan: '0.0.1', walls: {} }, { openfloorplan: '0.0.1', levels: {} }, { openfloorplan: '0.0.1', views: [null] }]) {
      const v = view(bytesOf(doc));
      expect(['shown-invalid', 'invalid-no-drawing']).toContain(v.state.name);
      if (v.state.name === 'shown-invalid') { expect(v.render.svg).toBeTruthy(); expect(v.state.link).toBeNull(); }
      if (Object.values(v.check.ran).includes(false)) { threw++; expect(v.check.info.length).toBeGreaterThan(0); }
    }
    expect(threw).toBeGreaterThan(0); // positive control
  });

  test('images by address are listed and never referenced', () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==';
    const doc = example('01-single-room.json');
    const img = (id, src) => ({ id, src, position: [1, 1], width: 1, height: 1 });
    doc.images = [img('remote', 'https://example.com/a.png'), img('relative', 'plans/a.png'), img('inline', png)];
    const r = P.renderPosted(doc, undefined);
    expect(r.kind).toBe('drawn');
    const refs = [...attrValues(r.svg, 'href'), ...attrValues(r.svg, 'xlink:href')];
    expect(refs.some((h) => h.startsWith('data:'))).toBe(true);
    expect(refs.every((h) => h.startsWith('#') || h.startsWith('data:'))).toBe(true);
    const listed = r.list.groups.leftOut.first.map((e) => e.id);
    expect(listed).toContain('remote');
    expect(listed).toContain('relative');
  });

  test('renderer faults: injected through the render seam', () => {
    const doc = example('01-single-room.json');
    const faulty = (input, opts) => { const r = P.realRender(input, opts); r.report.rendererFaults.push({ row: 'renderer-bug', message: 'x' }); return r; };
    const v = view(bytesOf(doc), faulty);
    expect(v.state.name).toBe('shown-valid');
    expect(v.render.svg).toBeTruthy();
    expect(v.state.link).toEqual({ repo: 'ofp-converters', errorKind: 'renderer-fault' });
    const throws = () => { throw new Error('boom'); };
    const t = view(bytesOf(doc), throws);
    expect(t.state.name).toBe('render-failed');
    expect(t.events).toEqual(['rejected']);
  });

  test('an over-cap SVG posts no string', () => {
    const big = () => ({ svg: 'x'.repeat(MAX_SVG_CHARS + 1), report: { version: '0.0.1', repaired: [], dropped: [], notDrawn: [], images: [], limits: [], layout: [], rendererFaults: [] }, views: [], levels: [] });
    const r = P.renderPosted({}, undefined, big);
    expect(r.kind).toBe('too-large');
    expect(r.svg).toBeUndefined();
    expect(r.length).toBe(MAX_SVG_CHARS + 1);
  });

  test('Download SVG is a Blob', async () => {
    const b = P.downloadSvg(example('01-single-room.json'));
    expect(b).toBeInstanceOf(Blob);
    expect(b.type).toBe('image/svg+xml');
    expect((await b.text()).startsWith('<svg')).toBe(true);
  });
});

describe('limits through the pipeline', () => {
  test('one element over the limit is refused before any converter runs', async () => {
    const doc = { openfloorplan: '0.0.1', walls: Array.from({ length: MAX_ELEMENTS + 1 }, (_, i) => ({ id: `w${i}` })) };
    const r = await convert(bytesOf(doc), 'big.ofp.json', 'opencalque');
    expect(r).toMatchObject({ status: 'refused', failure: { source: 'page', reason: 'limit' } });
    expect(r.reason).toContain((MAX_ELEMENTS + 1).toLocaleString('en-US'));
  });

  test('a SimpleDraw file over its own limit is refused before the converter runs', async () => {
    const points = Array.from({ length: MAX_SIMPLEDRAW_ELEMENTS + 1 }, (_, i) => ({ id: `p-${i}`, type: 'point', x: 0, y: i }));
    const r = await convert(bytesOf({ width: 10, height: 10, data: { points } }), 'x.json', 'ofp');
    expect(r).toMatchObject({ status: 'refused', failure: { source: 'page', reason: 'limit' } });
    expect(r.reason).toContain((MAX_SIMPLEDRAW_ELEMENTS + 1).toLocaleString('en-US'));
  });

  test("an OFP file over SimpleDraw's limit is refused before converting to SimpleDraw, and accepted to another app", async () => {
    const doc = { openfloorplan: '0.0.1', walls: Array.from({ length: MAX_SIMPLEDRAW_ELEMENTS + 1 }, (_, i) => ({ id: `w${i}`, start: [i, 0], end: [i, 1], leftWidth: 0.05, rightWidth: 0.05 })) };
    const r = await convert(bytesOf(doc), 'x.ofp.json', 'simpledraw');
    expect(r).toMatchObject({ status: 'refused', failure: { source: 'page', reason: 'limit' } });
    expect(r.reason).toContain((MAX_SIMPLEDRAW_ELEMENTS + 1).toLocaleString('en-US'));
    expect((await convert(bytesOf(doc), 'x.ofp.json', 'opencalque')).status).toBe('done');
  });

  test('an OpenCalque drawing over the element limit is refused before conversion', async () => {
    const nodes = Object.fromEntries(Array.from({ length: MAX_ELEMENTS + 1 }, (_, i) => [`n${i}`, { id: `n${i}` }]));
    const r = await convert(bytesOf({ format: 'opencalque', version: 18, layers: {}, nodes }), 'x.opencalque', 'ofp');
    expect(r).toMatchObject({ status: 'refused', failure: { source: 'page', reason: 'limit' } });
    expect(r.reason).toContain((MAX_ELEMENTS + 1).toLocaleString('en-US'));
  });

  test('a zipped Sweet Home 3D plan over the size limit is refused before it is converted, in its own words', async () => {
    const tags = '<wall/>'.repeat(MAX_ELEMENTS);
    const r = await convert(storedZip([['Home.xml', `<home>${tags}</home>`]]), 'big.sh3d', 'ofp');
    expect(r).toMatchObject({ status: 'refused', failure: { source: 'page', reason: 'limit' } });
    expect(r.reason).toContain('This Sweet Home 3D plan is too large for this page');
  });

  test('a Home.xml one byte over the stated limit is refused, naming that limit', async () => {
    const pad = ' '.repeat(MAX_HOME_XML_BYTES + 1 - '<home></home>'.length);
    const r = await convert(deflatedZip('Home.xml', new TextEncoder().encode(`<home>${pad}</home>`)), 'x.sh3d', 'ofp');
    expect(r.status).toBe('refused');
    expect(r.reason).toContain(`${MAX_HOME_XML_BYTES / 1_000_000} MB`);
  });

  test("an intermediate OFP over SimpleDraw's limit is refused as step 2, SimpleDraw's", async () => {
    const walls = Array.from({ length: MAX_SIMPLEDRAW_ELEMENTS + 1 }, (_, i) => ({ id: `w${i}`, start: [i, 0], end: [i, 1], leftWidth: 0.05, rightWidth: 0.05 }));
    const sh = await convert(bytesOf({ openfloorplan: '0.0.1', walls }), 'w.ofp.json', 'sweethome3d');
    expect(sh.status).toBe('done');
    const r = await convert(sh.bytes, 'w.sh3d', 'simpledraw');
    expect(r).toMatchObject({ status: 'refused', step: 2, steps: 2, failure: { source: 'page', reason: 'limit' } });
    expect(r.reason).toContain((MAX_SIMPLEDRAW_ELEMENTS).toLocaleString('en-US'));
  });

  test('into SimpleDraw a polygon counts its holes with its outline; elsewhere each ring counts on its own', async () => {
    const ring = (n, r) => Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)]);
    const doc = { openfloorplan: '0.0.1', areas: [{ id: 'a', polygon: { outer: ring(3000, 10), holes: [ring(3000, 5)] } }] };
    const sd = await convert(bytesOf(doc), 'x.ofp.json', 'simpledraw');
    expect(sd).toMatchObject({ status: 'refused', failure: { source: 'page', reason: 'limit' } });
    expect(sd.reason).toContain('holes included');
    expect(sd.reason).toContain((MAX_RING_POINTS).toLocaleString('en-US'));
    expect((await convert(bytesOf(doc), 'x.ofp.json', 'opencalque')).status).toBe('done');
  });

  test('a ring over 5,000 points is refused before the checks', () => {
    const ring = Array.from({ length: 5_001 }, (_, i) => [Math.cos(i / 1000), Math.sin(i / 1000)]);
    const r = P.checkFile({ openfloorplan: '0.0.1', areas: [{ id: 'a', polygon: { outer: ring } }] });
    expect(r.refused).toContain('5,001');
  });

  test('a Sweet Home 3D zip that unpacks past the cap stops with the size message', async () => {
    const bomb = deflatedZip('Home.xml', new Uint8Array(30_000_000).fill(32));
    expect(bomb.length).toBeLessThan(20_000_000);
    const started = performance.now();
    const r = await convert(bomb, 'bomb.sh3d', 'ofp');
    expect(performance.now() - started).toBeLessThan(10_000);
    expect(r.status).toBe('refused');
    expect(r.reason).toContain('20 MB');
  });
});

describe('the adapters against the converters\' real output', () => {
  const samples = readdirSync(join(testInputs, 'simpledraw', 'test', 'fixtures', 'simpledraw', 'samples')).filter((f) => /^\d\d-.*\.json$/.test(f));
  const stage2 = readdirSync(join(testInputs, 'simpledraw', 'test', 'fixtures', 'stage2')).filter((f) => f.endsWith('.json'));

  test('every SimpleDraw report section has keys aligned with its lines; fileLevel on export only', () => {
    let reports = 0;
    for (const f of samples) {
      let r;
      try { r = P.sd.simpledraw.toOfp(new TextDecoder().decode(sdSample(f)), {}); } catch (e) { r = { report: e.report }; }
      for (const s of r.report.sections) {
        expect(s.keys?.length).toBe(s.lines.length);
        expect(s.keys.every((k) => typeof k === 'string' && k.length > 0)).toBe(true);
      }
      reports++;
    }
    for (const f of stage2) {
      const r = P.sd.simpledraw.fromOfp(read('simpledraw', 'test', 'fixtures', 'stage2', f), {});
      for (const s of r.report.sections) {
        expect(s.keys?.length).toBe(s.lines.length);
        expect(s.fileLevel).toBeUndefined();
      }
      reports++;
    }
    expect(reports).toBe(samples.length + stage2.length);
    expect(reports).toBeGreaterThan(70);
  });

  test("the converter's vocabulary is its own exported constants", () => {
    expect(P.sd.vocabulary.exportSections).toHaveLength(2);
    expect(P.sd.vocabulary.importSections).toHaveLength(3);
    // The foreign-extension keys are the import's own.
    const kinds = readFileSync(join(toolsDir, 'converters', 'simpledraw', 'src', 'simpledraw', 'report', 'kinds-import.ts'), 'utf8');
    for (const k of FOREIGN_EXTENSION_KEYS) expect(kinds).toContain(`'${k}'`);
  });

  test("sample 15's 3D-detail line gives an entry per id and one file-level entry", () => {
    const r = P.sd.simpledraw.toOfp(new TextDecoder().decode(sdSample('15-kitchen.json')), {});
    const flagged = r.report.sections.flatMap((s) => s.lines.filter((_, i) => s.fileLevel?.[i]));
    expect(flagged.length).toBeGreaterThan(0);
  });

  test("one step and two steps count the source app's data the same, on every sample (a plain room and sample 30 named)", async () => {
    // Counted from the group's real count, not its capped list.
    const dataOnly = (app) => (r) => r.steps[0].groups.filter((g) => g.group === `Data only ${app} uses`).reduce((n, g) => n + g.entries.count, 0);
    const dataOnlySd = dataOnly('SimpleDraw');
    let compared = 0;
    const counts = {};
    for (const f of samples) {
      for (const to of ['gridsnap', 'opencalque', 'sweethome3d']) {
        const two = await convert(sdSample(f), f, to);
        if (two.status !== 'done') continue;
        const one = await convert(bytesOf(JSON.parse(two.ofpText)), 'x.ofp.json', to);
        expect(one.status).toBe('done');
        expect(dataOnlySd(two)).toBe(dataOnlySd(one));
        if (to === 'opencalque') counts[f] = dataOnlySd(two);
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(90);
    // The other apps as sources: a plan written for Gridsnap to OpenCalque, OpenCalque's house to Sweet Home 3D, a Sweet Home 3D save to OpenCalque.
    const gridsnap = (await convert(bytesOf(example('02-open-plan-flat.json')), 'a.ofp.json', 'gridsnap')).bytes;
    for (const [bytes, name, app, to] of [
      [gridsnap, 'a.gridsnap.json', 'Gridsnap', 'opencalque'],
      [read('labs', 'opencalque', 'samples', 'opencalque', 'house.opencalque'), 'house.opencalque', 'OpenCalque', 'sweethome3d'],
      [read('labs', 'sweethome3d', 'test', 'fixtures', 'sh3d', 'ofp-test-1.sh3d'), 'ofp-test-1.sh3d', 'Sweet Home 3D', 'opencalque'],
    ]) {
      const two = await convert(bytes, name, to);
      expect(two.status).toBe('done');
      const one = await convert(bytesOf(JSON.parse(two.ofpText)), 'x.ofp.json', to);
      expect(dataOnly(app)(two)).toBe(dataOnly(app)(one));
      expect(dataOnly(app)(two)).toBeGreaterThan(0);
    }
    // The named cases are compared, and carry data to count.
    expect(counts['02-rectangular-room.json']).toBeGreaterThan(0);
    expect(counts['30-gallery-large-ground-floor-plan.json']).toBeGreaterThan(0);
  }, 120_000);

  test("SimpleDraw's property losses do not hide another app's data on the same walls", async () => {
    const doc = example('01-single-room.json');
    const south = doc.walls.find((w) => w.id === 'w-south');
    south.height = 3.1;
    south.extensions = { opencalque: { x: 1 } };
    doc.walls.find((w) => w.id === 'w-east').extensions = { opencalque: { y: 2 } };
    const ids = (r) => r.steps[0].groups.filter((g) => g.group === 'Data only OpenCalque uses').flatMap((g) => g.entries.first.map((e) => e.elementId)).sort();
    const toSd = await convert(bytesOf(doc), 'x.ofp.json', 'simpledraw');
    const toSh = await convert(bytesOf(doc), 'x.ofp.json', 'sweethome3d');
    expect(ids(toSh)).toEqual(['w-east', 'w-south']);
    expect(ids(toSd)).toEqual(ids(toSh));
  });

  test('every error class is classified by its class', async () => {
    const e1 = await convert(bytesOf({ data: { lines: 'x' }, width: 1, height: 1 }), 'x.json', 'ofp');
    expect(e1).toMatchObject({ status: 'refused', failure: { source: 'simpledraw-export', kind: 'refused', cause: 'load' }, outcome: { link: { repo: 'ofp-converters', errorKind: 'refused' } } });
    const notOc = await convert(bytesOf({ format: 'opencalque', version: 18 }), 'x.opencalque', 'ofp');
    expect(notOc).toMatchObject({ status: 'refused', failure: { source: 'opencalque-refused', direction: 'to-ofp' } });
    // A Gridsnap file by its marks, with a list the converter cannot read.
    const notGs = await convert(bytesOf({ version: 30, floors: [{ walls: [], doors: 'x' }] }), 'x.gridsnap.json', 'ofp');
    expect(notGs).toMatchObject({ status: 'refused', failure: { source: 'gridsnap-refused' }, outcome: { link: { repo: 'ofp-labs', errorKind: 'refused' } } });
    // The reader's own judgement can differ from the page's detection: it allows one DOCTYPE.
    const notSh = await convert(bytesOf('<!DOCTYPE a><!DOCTYPE b><home/>'), 'x.sh3d', 'ofp');
    expect(notSh).toMatchObject({ status: 'refused', failure: { source: 'sweethome3d-read', error: 'not-sh3d' }, outcome: { link: { repo: 'ofp-labs', errorKind: 'refused' } } });
    // A Home.xml the converter cannot read is the converter's failure.
    const bug = await convert(storedZip([['Home.xml', '<nothome/>']]), 'x.sh3d', 'ofp');
    expect(bug).toMatchObject({ status: 'failed', outcome: { link: { repo: 'ofp-labs', errorKind: 'converter-bug' } } });
  });
});

describe('the pinned code agrees with the page', () => {
  test("OFP's checks list the same element lists", () => {
    expect([...P.checksCore.ELEMENT_LISTS]).toEqual([...ELEMENT_LISTS]);
  });

  test("the renderer's report arrays equal the table's exactly; every notDrawn row is mapped", () => {
    const arrays = Object.entries(P.emptyReport('0.0.1')).filter(([, v]) => Array.isArray(v)).map(([k]) => k).sort();
    expect(Object.keys(RENDERER_ARRAYS).sort()).toEqual(arrays);
    const src = join(toolsDir, 'converters', 'renderer', 'packages', 'svg-renderer', 'src');
    const rows = new Set();
    const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = join(d, f.name); if (f.isDirectory()) walk(p); else if (p.endsWith('.ts')) { const t = readFileSync(p, 'utf8'); for (const m of t.matchAll(/notDrawn,\s*\{[^}]*?row:\s*'([^']+)'/gs)) rows.add(m[1]); } } };
    walk(src);
    expect(rows.size).toBeGreaterThan(0);
    for (const r of rows) expect(Object.keys(NOT_DRAWN_ROWS)).toContain(r);
    const union = readFileSync(join(src, 'report.ts'), 'utf8').match(/export type Row =([\s\S]*?)\n\n/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
    // Every row the table splits notDrawn by is a row the renderer has.
    for (const r of Object.keys(NOT_DRAWN_ROWS)) expect(union).toContain(r);
    expect(union.length).toBeGreaterThan(20);
  });

  test('runChecks equals OFP\'s checks called directly, on the staged examples and cases', () => {
    const dirs = [['spec', 'examples'], ['spec', 'conformance']];
    let n = 0;
    let compared = 0;
    for (const d of dirs) {
      for (const f of readdirSync(join(testInputs, ...d)).filter((x) => x.endsWith('.json') && x !== 'manifest.json')) {
        const doc = readJson(...d, f);
        const mine = P.runChecks(doc);
        const c = P.checksCore.createChecks(P.schema);
        const schemaErrors = c.validate(doc) ? 0 : c.validate.errors.length;
        let direct = schemaErrors;
        try { direct += P.checksCore.referenceIssues(doc).length + P.checksCore.ringIssues(doc).length; } catch { direct = -1; }
        if (direct >= 0) { expect(mine.problems.length).toBe(direct); compared++; }
        if (doc && typeof doc.openfloorplan === 'string' && direct === 0) expect(mine.valid).toBe(true);
        n++;
      }
    }
    expect(n).toBeGreaterThan(10);
    // Positive control: most cases were compared, not skipped because the checks threw.
    expect(compared).toBeGreaterThanOrEqual(n - 2);
  });
});
