import { describe, expect, test } from 'bun:test';
import { cap, hidden } from '../../src/app/report/caps.ts';
import { countSteps, groupEntries } from '../../src/app/report/count.ts';
import { FOREIGN_KEY, foreignEntries, simpledrawCanvasView } from '../../src/app/report/foreign.ts';

const step = (from, to, entries, extra = {}) => ({
  from, to, converter: from === 'ofp' ? to : from, entries, complete: true, warnings: [], ...extra,
});
const lost = (id) => ({ kind: 'lost', elementId: id, text: 'left out' });
const changed = (id) => ({ kind: 'changed', elementId: id, text: 'drawn as' });
const appOnly = (app, id) => ({ kind: 'appOnly', app, elementId: id, text: `${app} data` });
const info = { kind: 'info', fileLevel: true, text: 'note' };

describe('counting', () => {
  test("a step counts lost and changed; information never counts", () => {
    const c = countSteps([step('ofp', 'opencalque', [lost('a'), changed('b'), info])]);
    expect(c.steps[0].count).toBe(2);
    expect(c.total).toBe(2);
    expect(c.atLeast).toBe(false);
  });

  test('one step from an app to OFP: its own data is shown and not counted', () => {
    const c = countSteps([step('simpledraw', 'ofp', [appOnly('simpledraw', 'a'), appOnly('simpledraw', 'b')])]);
    expect(c.total).toBe(0);
    expect(c.steps[0].entries.every((e) => e.kind === 'appOnly' && !e.counted)).toBe(true);
  });

  test("appOnly entries are never counted, in one step or two; computed data of the source app is, once per element", () => {
    const own = foreignEntries({ openfloorplan: '0.0.1', walls: [{ id: 'a', extensions: { simpledraw: { fp: 1 } } }, { id: 'b', extensions: { simpledraw: { fp: 2 } } }] }, { to: 'sweethome3d', only: ['simpledraw'] });
    const c = countSteps([
      step('simpledraw', 'ofp', [appOnly('simpledraw', 'a'), lost('c'), ...own, ...own]),
      step('ofp', 'sweethome3d', [lost('d')], { complete: false, incomplete: 'converter-incomplete' }),
    ]);
    expect(c.steps[0].count).toBe(3); // c, then a and b once each
    expect(c.steps[0].entries.filter((e) => e.group === 'Data only SimpleDraw uses' && e.counted).map((e) => e.elementId)).toEqual(['a', 'b']);
    expect(c.steps[0].entries.find((e) => e.kind === 'appOnly').counted).toBe(false);
    expect(c.steps[1].count).toBe(1);
    expect(c.total).toBe(4);
    expect(c.atLeast).toBe(true);
  });

  test('"at least" only when some step is incomplete; zero is zero only when complete', () => {
    expect(countSteps([step('opencalque', 'ofp', [], { complete: false })])).toMatchObject({ total: 0, atLeast: true });
    expect(countSteps([step('ofp', 'opencalque', [])])).toMatchObject({ total: 0, atLeast: false });
    expect(countSteps([step('ofp', 'opencalque', [], { incomplete: 'converter-incomplete' })]).atLeast).toBe(true);
  });

  test('computed foreign entries count once per element; an element the step loses still has its data counted', () => {
    const doc = {
      openfloorplan: '0.0.1',
      walls: [
        { id: 'w1', extensions: { opencalque: { a: 1 }, other: { b: 2 } } },
        { id: 'w2', extensions: { opencalque: { a: 1 } } },
      ],
    };
    const own = [lost('w2')];
    const foreign = foreignEntries(doc, { to: 'sweethome3d' });
    expect(foreign.map((e) => [e.elementId, e.app])).toEqual([['w1', 'opencalque'], ['w1', 'other'], ['w2', 'opencalque']]);
    // w2 lost, w1's data once, w2's data once.
    const c = countSteps([step('ofp', 'sweethome3d', [...own, ...foreign])]);
    expect(c.steps[0].count).toBe(3);
  });

  test('dropped-plus-foreign: a converter\'s foreign lines are replaced by the computed entries', () => {
    const doc = { openfloorplan: '0.0.1', walls: [{ id: 'w1', extensions: { opencalque: { a: 1 } } }] };
    const foreign = foreignEntries(doc, { to: 'simpledraw' });
    expect(foreign).toEqual([{ kind: 'lost', app: 'opencalque', elementId: 'w1', text: 'Data only OpenCalque uses', group: 'Data only OpenCalque uses', key: FOREIGN_KEY }]);
  });
});

describe('caps', () => {
  test('201 entries: the count stays 201, 200 are listed, and 1 more', () => {
    const c = cap(Array.from({ length: 201 }, (_, i) => i));
    expect(c.count).toBe(201);
    expect(c.first).toHaveLength(200);
    expect(hidden(c)).toBe(1);
  });

  test('a 201-entry loss group shows a total of 201', () => {
    const entries = Array.from({ length: 201 }, (_, i) => ({ ...lost(`w${i}`), group: 'walls' }));
    const c = countSteps([step('ofp', 'opencalque', entries)]);
    const groups = groupEntries(c.steps[0].entries);
    expect(groups).toHaveLength(1);
    expect(groups[0].entries.count).toBe(201);
    expect(groups[0].entries.first).toHaveLength(200);
    expect(c.total).toBe(201);
  });

  test("two steps, 250 elements of the source app's data: step 1's count is 250 after capping", () => {
    const doc = { openfloorplan: '0.0.1', walls: Array.from({ length: 250 }, (_, i) => ({ id: `n${i}`, extensions: { opencalque: { x: 1 } } })) };
    const c = countSteps([step('opencalque', 'ofp', foreignEntries(doc, { to: 'simpledraw', only: ['opencalque'] })), step('ofp', 'simpledraw', [])]);
    const groups = groupEntries(c.steps[0].entries);
    expect(c.steps[0].count).toBe(250);
    expect(groups[0]).toMatchObject({ kind: 'lost', group: 'Data only OpenCalque uses' });
    expect(groups[0].entries.count).toBe(250);
    expect(groups[0].entries.first).toHaveLength(200);
  });

  test('groups come in kind order, then in the order each first appears', () => {
    const groups = groupEntries([
      { ...info, counted: false },
      { ...changed('a'), group: 'g1', counted: true },
      { ...lost('b'), group: 'g2', counted: true },
      { ...lost('c'), group: 'g3', counted: true },
      { ...lost('d'), group: 'g2', counted: true },
    ]);
    expect(groups.map((g) => [g.kind, g.group])).toEqual([['lost', 'g2'], ['lost', 'g3'], ['changed', 'g1'], ['info', undefined]]);
  });
});

describe('foreign data (computed from the file)', () => {
  const held = [
    { id: 'p1', type: 'point' },
    { id: 'l1', type: 'line' },
    { id: 'e1', type: 'ellipse' },
    { id: 'i1', type: 'item' },
  ];
  const doc = {
    openfloorplan: '0.0.1',
    extensions: { simpledraw: { elements: held, header: { colour: 1 } }, acme: { x: 1 } },
    levels: [{ id: 'g', extensions: { opencalque: { slab: 1 } } }],
    views: [{ id: 'simpledraw.canvas', bounds: [[0, 0], [10, 0], [10, 10], [0, 10]], extensions: { opencalque: {} } }],
    defaultView: 'simpledraw.canvas',
  };

  test("SimpleDraw's held elements count one by one, without points and ellipses; the rest of its extension is one entry", () => {
    const f = foreignEntries(doc, { to: 'opencalque' });
    const sd = f.filter((e) => e.app === 'simpledraw');
    expect(sd.map((e) => e.elementId ?? 'file')).toEqual(['l1', 'i1', 'file']);
  });

  test('a namespace that is none of the three apps is grouped under its own name', () => {
    const f = foreignEntries(doc, { to: 'opencalque' });
    expect(f.find((e) => e.app === 'acme')).toMatchObject({ fileLevel: true, group: 'Data only acme uses' });
  });

  test("the target's own namespace, and namespaces counted in an earlier step, are not foreign", () => {
    expect(foreignEntries(doc, { to: 'opencalque' }).some((e) => e.app === 'opencalque')).toBe(false);
    expect(foreignEntries(doc, { to: 'sweethome3d', exclude: ['simpledraw'] }).some((e) => e.app === 'simpledraw')).toBe(false);
  });

  test('levels and views carry foreign extensions', () => {
    const f = foreignEntries(doc, { to: 'sweethome3d' });
    expect(f.filter((e) => e.app === 'opencalque').map((e) => e.elementId)).toEqual(['g', 'simpledraw.canvas']);
  });

  test('the canvas view is skipped only when the target is SimpleDraw', () => {
    expect(foreignEntries(doc, { to: 'simpledraw' }).filter((e) => e.app === 'opencalque').map((e) => e.elementId)).toEqual(['g']);
    expect(foreignEntries(doc, { to: 'sweethome3d' }).some((e) => e.elementId === 'simpledraw.canvas')).toBe(true);
  });

  test("SimpleDraw's canvas view: the default view when its bounds give a canvas, else simpledraw.canvas", () => {
    const box = [[0, 0], [4, 0], [4, 3], [0, 3]];
    const v = (id, bounds) => ({ id, bounds });
    expect(simpledrawCanvasView({ views: [v('a', box), v('simpledraw.canvas', box)], defaultView: 'a' }).id).toBe('a');
    expect(simpledrawCanvasView({ views: [v('a', [[0, 0], [1, 0]]), v('simpledraw.canvas', box)], defaultView: 'a' }).id).toBe('simpledraw.canvas');
    expect(simpledrawCanvasView({ views: [v('simpledraw.canvas', [])] }).id).toBe('simpledraw.canvas');
    expect(simpledrawCanvasView({ views: [v('a', box)] })).toBeUndefined();
  });

  test('one step and two steps count the held elements equally, by id', () => {
    // Two steps: step 1 counts the source app's data on the intermediate OFP, as one step would.
    const step1 = foreignEntries(doc, { to: 'opencalque', only: ['simpledraw'] });
    const two = countSteps([step('simpledraw', 'ofp', step1), step('ofp', 'opencalque', foreignEntries(doc, { to: 'opencalque', exclude: ['simpledraw'] }))]);
    const one = countSteps([step('ofp', 'opencalque', foreignEntries(doc, { to: 'opencalque' }))]);
    const ids = (c) => c.steps.flatMap((s) => s.entries).filter((e) => e.counted && ['l1', 'i1', 'p1', 'e1'].includes(e.elementId)).map((e) => e.elementId).sort();
    expect(ids(one)).toEqual(ids(two));
    expect(ids(one)).toEqual(['i1', 'l1']);
  });

  test('never throws on a malformed file', () => {
    for (const d of [null, [], { extensions: 3, walls: [null, 3, { id: 1 }], levels: {}, views: [null] }, { extensions: { simpledraw: { elements: 'x' } } }]) {
      expect(() => foreignEntries(d, { to: 'opencalque' })).not.toThrow();
    }
  });
});
