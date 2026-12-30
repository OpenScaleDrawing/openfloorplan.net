import { describe, expect, test } from 'bun:test';
import {
  MAX_ELEMENTS, MAX_FILE_BYTES, MAX_RING_POINTS, MAX_TOTAL_RING_POINTS,
  elementBreach, fileSizeBreach, ofpElementCount, opencalqueElementCount, ringBreach, ringPoints,
  gridsnapElementCount, simpledrawElementCount, sweethome3dElementCount,
} from '../../src/app/limits.ts';

const ring = (n) => Array.from({ length: n }, (_, i) => [Math.cos(i), Math.sin(i)]);
const base = { openfloorplan: '0.0.1' };

// One case per ring source OFP's ring check walks.
const sources = {
  'view bounds': (r) => ({ views: [{ id: 'v', bounds: r }] }),
  'level footprint': (r) => ({ levels: [{ id: 'g', footprint: r }] }),
  'polygon shape': (r) => ({ shapes: [{ id: 's', kind: 'polygon', outer: r }] }),
  'polygon shape hole': (r) => ({ shapes: [{ id: 's', kind: 'polygon', outer: ring(3), holes: [r] }] }),
  area: (r) => ({ areas: [{ id: 'a', polygon: { outer: r } }] }),
  'floor opening': (r) => ({ floorOpenings: [{ id: 'f', polygon: { outer: r } }] }),
  worktop: (r) => ({ worktops: [{ id: 'k', polygon: { outer: r } }] }),
  'room derived polygon': (r) => ({ rooms: [{ id: 'r', derived: { polygon: { outer: r } } }] }),
};

describe('points per ring', () => {
  for (const [name, make] of Object.entries(sources)) {
    test(`${name}: accepted at ${MAX_RING_POINTS}, refused at ${MAX_RING_POINTS + 1}`, () => {
      expect(ringBreach({ ...base, ...make(ring(MAX_RING_POINTS)) })).toBeUndefined();
      expect(ringBreach({ ...base, ...make(ring(MAX_RING_POINTS + 1)) })).toMatchObject({ limit: 'ring-points', value: MAX_RING_POINTS + 1 });
    });
  }

  test('a shape that is not a polygon is not one of the rings', () => {
    expect(ringPoints({ shapes: [{ id: 's', kind: 'polyline', outer: ring(9000) }] }).longest).toBe(0);
  });

  test(`total ring points: accepted at ${MAX_TOTAL_RING_POINTS}, refused at ${MAX_TOTAL_RING_POINTS + 1}`, () => {
    const areas = (n, extra) => Array.from({ length: n }, (_, i) => ({ id: `a${i}`, polygon: { outer: ring(i === 0 ? 5000 + extra : 5000) } }));
    // 10 rings of 5,000; one ring of 5,001 would break the other limit, so the
    // extra point goes in a ring of its own.
    expect(ringBreach({ ...base, areas: areas(10, 0) })).toBeUndefined();
    expect(ringPoints({ ...base, areas: areas(10, 0) }).total).toBe(50_000);
    const over = { ...base, areas: areas(10, 0), views: [{ id: 'v', bounds: [[0, 0]] }] };
    expect(ringBreach(over)).toMatchObject({ limit: 'total-ring-points', value: 50_001 });
  });

  test('malformed files never make it throw', () => {
    for (const doc of [
      { ...base, walls: [null] }, { ...base, walls: {} }, { ...base, levels: {} }, { ...base, views: [null] },
      null, 3, [], { views: [{ bounds: 'x' }], areas: [{ polygon: { outer: 1, holes: 'x' } }], rooms: [{ derived: null }] },
    ]) {
      expect(() => ringPoints(doc)).not.toThrow();
      expect(() => ofpElementCount(doc)).not.toThrow();
      expect(() => simpledrawElementCount(doc)).not.toThrow();
      expect(() => opencalqueElementCount(doc)).not.toThrow();
    }
  });
});

describe('elements', () => {
  test('OFP: every top-level list counts, as the SimpleDraw converter counts', () => {
    const n = MAX_ELEMENTS;
    const doc = { ...base, walls: Array(n * 0.4).fill({}), items: Array(n * 0.4).fill({}), openings: Array(n * 0.2).fill({}) };
    expect(ofpElementCount(doc)).toBe(MAX_ELEMENTS);
    expect(elementBreach(ofpElementCount(doc))).toBeUndefined();
    expect(elementBreach(ofpElementCount({ ...doc, levels: [{}] }))).toMatchObject({ limit: 'elements', value: MAX_ELEMENTS + 1 });
  });

  test('SimpleDraw: the lists in data', () => {
    expect(simpledrawElementCount({ width: 1, height: 1, data: { points: Array(30_000).fill({}), lines: Array(20_000).fill({}) } })).toBe(50_000);
  });

  test('OpenCalque: its nodes', () => {
    expect(opencalqueElementCount({ format: 'opencalque', nodes: { a: {}, b: {} } })).toBe(2);
  });

  test('Gridsnap: the lists of every floor', () => {
    expect(gridsnapElementCount({ version: 30, floors: [{ walls: [1, 2], doors: [3], name: 'G' }, { walls: [4], underlay: null }, null] })).toBe(4);
    for (const v of [null, 3, [], {}, { floors: 'x' }]) expect(gridsnapElementCount(v)).toBe(0);
  });

  test('Sweet Home 3D: start tags, a coarse count', () => {
    expect(sweethome3dElementCount('<?xml version="1.0"?><home><wall/><wall></wall><!-- <x> --></home>')).toBe(4);
  });
});

test('file size: 20,000,000 bytes accepted, 20,000,001 refused', () => {
  expect(MAX_FILE_BYTES).toBe(20_000_000);
  expect(fileSizeBreach(20_000_000)).toBeUndefined();
  expect(fileSizeBreach(20_000_001)).toMatchObject({ limit: 'file-bytes' });
});
