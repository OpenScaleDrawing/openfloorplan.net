// The browser floor.
import { describe, expect, test } from 'bun:test';
import { PROBE_URL, browserLimit, deflateRaw, moduleWorkers, pageSupported } from '../../src/app/support.ts';
import { outcomeOf } from '../../src/app/outcomes.ts';

describe('module workers', () => {
  test("the probe's URL cannot be parsed", () => {
    expect(PROBE_URL).toBe('http://[');
    expect(() => new URL(PROBE_URL)).toThrow();
  });

  test('a Worker that reads type is supported; one that ignores it is not', () => {
    const urls = [];
    class Reads { constructor (url, o) { urls.push(url); void o.type; throw new SyntaxError('bad url'); } }
    class Ignores { constructor (url) { urls.push(url); throw new SyntaxError('bad url'); } }
    expect(moduleWorkers(Reads)).toBe(true);
    expect(moduleWorkers(Ignores)).toBe(false);
    expect(moduleWorkers(null)).toBe(false);
    expect(urls).toEqual([PROBE_URL, PROBE_URL]);
  });

  test('an engine that returns an object anyway has it terminated', () => {
    let terminated = false;
    class Returns { constructor (_u, o) { void o.type; } terminate () { terminated = true; } }
    expect(moduleWorkers(Returns)).toBe(true);
    expect(terminated).toBe(true);
  });
});

describe('deflate-raw', () => {
  test('present, refusing the format, or missing', () => {
    expect(deflateRaw(class { constructor (f) { if (f !== 'deflate-raw') throw new TypeError(); } })).toBe(true);
    expect(deflateRaw(class { constructor () { throw new TypeError('unsupported'); } })).toBe(false);
    expect(deflateRaw(null)).toBe(false);
  });

  test('without it the converter refuses only a zip recognised as Sweet Home 3D; the viewer is unaffected', () => {
    const none = { moduleWorkers: true, deflateRaw: false };
    expect(browserLimit('converter', { format: 'sweethome3d', container: 'zip' }, none)).toBe('no-deflate-raw');
    expect(browserLimit('converter', { format: 'sweethome3d', container: 'xml', text: '<home/>' }, none)).toBeUndefined();
    expect(browserLimit('converter', { format: 'ofp', text: '', doc: {} }, none)).toBeUndefined();
    expect(browserLimit('viewer', { format: 'sweethome3d', container: 'zip' }, none)).toBeUndefined();
    expect(browserLimit('converter', { format: 'sweethome3d', container: 'zip' }, { moduleWorkers: true, deflateRaw: true })).toBeUndefined();
    expect(pageSupported(none)).toBe(true);
  });

  test('neither browser limitation offers a report link', () => {
    expect(outcomeOf({ source: 'page', reason: 'no-deflate-raw' }).link).toBeNull();
    expect(outcomeOf({ source: 'page', reason: 'browser-too-old' }).link).toBeNull();
  });
});
