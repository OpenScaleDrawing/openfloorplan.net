import { describe, expect, test } from 'bun:test';
import { reportLink, viewerOffersLink } from '../../src/app/report-link.ts';
import { common } from '../../src/app/copy/common.ts';
import { viewerStep, viewerLink } from '../../src/app/ui/viewer.ts';

const SENTINEL = 'ZZSENTINELZZ';
const base = {
  repo: 'ofp-converters', page: 'converter', errorKind: 'converter-bug', from: 'simpledraw', to: 'sweethome3d',
  step: { n: 1, of: 2 }, pins: { simpledraw: 'abc1234', labs: 'def5678', renderer: '0123456' },
};

describe('report link', () => {
  test('a new issue in the repo, with only title and body', () => {
    const url = new URL(reportLink(base));
    expect(`${url.origin}${url.pathname}`).toBe('https://github.com/OpenScaleDrawing/ofp-converters/issues/new');
    expect([...url.searchParams.keys()]).toEqual(['title', 'body']);
    const body = url.searchParams.get('body');
    expect(body).toContain('from: simpledraw');
    expect(body).toContain('step: 1 of 2');
    expect(body).toContain('error: converter-bug');
    expect(body).toContain('simpledraw: abc1234');
    expect(body.endsWith(common.issueClosing)).toBe(true);
  });

  test('carries no sentinel: anything that is not an enum or a pin is refused', () => {
    expect(reportLink(base)).not.toContain(SENTINEL);
    expect(() => reportLink({ ...base, from: SENTINEL })).toThrow();
    expect(() => reportLink({ ...base, repo: SENTINEL })).toThrow();
    expect(() => reportLink({ ...base, errorKind: SENTINEL })).toThrow();
    expect(() => reportLink({ ...base, pins: { simpledraw: SENTINEL } })).toThrow();
    expect(() => reportLink({ ...base, step: { n: 3, of: 2 } })).toThrow();
    // Components the page does not pin are not written.
    expect(reportLink({ ...base, pins: { ...base.pins, [SENTINEL]: 'abc1234' } })).not.toContain(SENTINEL);
  });
});

describe('viewer report-link rule', () => {
  test('offered only for faults of the page\'s own code', () => {
    for (const c of ['renderer-fault', 'renderer-throw', 'missing-svg', 'parsererror', 'worker-crash']) expect(viewerOffersLink(c)).toBe(true);
    for (const c of ['file-problems', 'refused', 'check-guard', 'timeout', 'cancelled', 'browser-limit']) expect(viewerOffersLink(c)).toBe(false);
  });

  const checked = (verdict) => {
    let s = viewerStep({ name: 'empty' }, { type: 'file', name: 'a.ofp.json' }).state;
    s = viewerStep(s, { type: 'check' }).state;
    return viewerStep(s, { type: 'verdict', verdict }).state;
  };

  test('in the reducer: no link for the file\'s own problems, a link for a renderer fault or failure', () => {
    const invalid = checked({ valid: false, problems: 3 });
    expect(viewerLink(viewerStep(invalid, { type: 'render', result: 'drawn' }).state)).toBeNull();
    expect(viewerLink(viewerStep(invalid, { type: 'render', result: 'rejected' }).state)).toBeNull();
    expect(viewerLink(viewerStep(invalid, { type: 'render', result: 'timeout' }).state)).toBeNull();
    expect(viewerLink(viewerStep(invalid, { type: 'render', result: 'faults' }).state)).toEqual({ repo: 'ofp-converters', errorKind: 'renderer-fault' });
    for (const result of ['throw', 'missing-svg', 'parsererror']) {
      expect(viewerLink(viewerStep(invalid, { type: 'render', result }).state)).not.toBeNull();
    }
    let s = viewerStep({ name: 'empty' }, { type: 'file', name: 'x' }).state;
    expect(viewerLink(viewerStep(s, { type: 'refuse', reason: 'r' }).state)).toBeNull();
    expect(viewerLink(viewerStep(s, { type: 'other-format', format: 'SimpleDraw' }).state)).toBeNull();
    s = viewerStep(s, { type: 'check' }).state;
    expect(viewerLink(viewerStep(s, { type: 'crash' }).state)).not.toBeNull();
  });
});
