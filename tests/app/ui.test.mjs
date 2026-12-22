import { describe, expect, test } from 'bun:test';
import { canConvert, canPick, converterLive, converterStep } from '../../src/app/ui/converter.ts';
import { viewerLive, viewerStep } from '../../src/app/ui/viewer.ts';
import { MAX_SCALE, MIN_SCALE, nextScale, scrollFor } from '../../src/app/ui/zoom.ts';
import { common } from '../../src/app/copy/common.ts';

const run = (step, actions, s = { name: 'empty' }) => actions.reduce((st, a) => step(st, a).state, s);
const name = (k) => ({ ofp: 'Open Floor Plan', simpledraw: 'SimpleDraw', opencalque: 'OpenCalque', sweethome3d: 'Sweet Home 3D' })[k];
const link = { repo: 'openfloorplan.net', errorKind: 'refused' };

describe('converter reducer', () => {
  const read = [{ type: 'file', name: 'k.json' }, { type: 'detected', from: 'simpledraw' }];

  test('"to" lists other formats; Convert only once one is picked', () => {
    const s = run(converterStep, read);
    expect(s).toMatchObject({ name: 'read', from: 'simpledraw' });
    expect(canPick(s)).toBe(true);
    expect(canConvert(s)).toBe(false);
    expect(run(converterStep, [{ type: 'pick', to: 'simpledraw' }], s).to).toBeUndefined();
    expect(canConvert(run(converterStep, [{ type: 'pick', to: 'ofp' }], s))).toBe(true);
    expect(converterLive(s, name)).toBe('Read as a SimpleDraw file.');
  });

  test('an OFP-like hint reaches refused-read with the hint as its reason, and offers the link', () => {
    const s = run(converterStep, [{ type: 'file', name: 'x.json' }, { type: 'refuse-read', reason: common.hintNoVersion, link }]);
    expect(s).toEqual({ name: 'refused-read', file: 'x.json', reason: common.hintNoVersion, link });
    expect(converterLive(s, name)).toBe(common.hintNoVersion);
  });

  test('converting shows its step; Cancel returns to read and sends no event', () => {
    let s = run(converterStep, [...read, { type: 'pick', to: 'opencalque' }, { type: 'convert', steps: 2 }, { type: 'step', n: 2 }]);
    expect(converterLive(s, name)).toBe('Converting, step 2 of 2…');
    const t = converterStep(s, { type: 'cancel' });
    expect(t.state).toEqual({ name: 'read', file: 'k.json', from: 'simpledraw', to: 'opencalque' });
    expect(t.event).toBeUndefined();
  });

  test('from refused, failed or too-slow, Convert runs again', () => {
    for (const end of [{ type: 'convert-failed', outcome: 'refused', reason: 'r', link }, { type: 'convert-failed', outcome: 'failed', reason: 'r', link }, { type: 'timeout', link }]) {
      const s = run(converterStep, [...read, { type: 'pick', to: 'ofp' }, { type: 'convert', steps: 1 }, end]);
      expect(canConvert(s)).toBe(true);
      expect(run(converterStep, [{ type: 'convert', steps: 1 }], s).name).toBe('converting');
    }
  });

  test('drawing problems never undo done', () => {
    const done = run(converterStep, [...read, { type: 'pick', to: 'ofp' }, { type: 'convert', steps: 1 }, { type: 'converted', output: 'k.ofp.json' }]);
    expect(done.drawing).toEqual({ state: 'drawing' });
    expect(run(converterStep, [{ type: 'render-bug', link }], done)).toMatchObject({ name: 'done', drawing: { state: 'bug', link } });
    expect(run(converterStep, [{ type: 'render', result: 'too-large' }], done)).toMatchObject({ name: 'done', drawing: { state: 'too-large' } });
    expect(run(converterStep, [{ type: 'render', result: 'faults' }], done)).toMatchObject({ name: 'done', drawing: { state: 'shown', faults: true } });
    // Cancel of the render keeps done, with the too-complex substitute, and sends nothing.
    const t = converterStep(done, { type: 'cancel' });
    expect(t.state).toMatchObject({ name: 'done', drawing: { state: 'too-complex' } });
    expect(t.event).toBeUndefined();
    expect(converterLive(done, name)).toBe('Done. k.ofp.json is ready to download.');
  });

  test('changing "to" in done clears the result', () => {
    const done = run(converterStep, [...read, { type: 'pick', to: 'ofp' }, { type: 'convert', steps: 1 }, { type: 'converted', output: 'k.ofp.json' }]);
    expect(run(converterStep, [{ type: 'pick', to: 'opencalque' }], done)).toEqual({ name: 'read', file: 'k.json', from: 'simpledraw', to: 'opencalque' });
  });

  test('a new file clears everything; an unsupported browser stays unsupported', () => {
    const done = run(converterStep, [...read, { type: 'pick', to: 'ofp' }, { type: 'convert', steps: 1 }, { type: 'converted', output: 'k.ofp.json' }]);
    expect(run(converterStep, [{ type: 'file', name: 'b.json' }], done)).toEqual({ name: 'reading', file: 'b.json' });
    expect(run(converterStep, [{ type: 'init', supported: false }, { type: 'file', name: 'b' }])).toEqual({ name: 'unsupported' });
  });
});

describe('viewer reducer', () => {
  const checking = [{ type: 'file', name: 'a.ofp.json' }, { type: 'check' }];

  test('a SimpleDraw file on the viewer is other-format, rejected, with no link', () => {
    const t = viewerStep(run(viewerStep, [{ type: 'file', name: 'k.json' }]), { type: 'other-format', format: 'SimpleDraw' });
    expect(t).toEqual({ state: { name: 'other-format', file: 'k.json', format: 'SimpleDraw' }, event: 'rejected' });
  });

  test('a no-version file: checked, then R rejects it, so invalid-no-drawing with its problems', () => {
    const t = viewerStep(run(viewerStep, [...checking, { type: 'verdict', verdict: { valid: false, problems: 4 } }]), { type: 'render', result: 'rejected' });
    expect(t.state).toEqual({ name: 'invalid-no-drawing', file: 'a.ofp.json', verdict: { valid: false, problems: 4 } });
    expect(t.event).toBe('rejected');
  });

  test('verdict counts, singular and plural', () => {
    const one = run(viewerStep, [...checking, { type: 'verdict', verdict: { valid: false, problems: 1 } }, { type: 'render', result: 'rejected' }]);
    expect(viewerLive(one, '0.0.1')).toBe('Not valid OFP 0.0.1: 1 problem');
    const two = run(viewerStep, [...checking, { type: 'verdict', verdict: { valid: false, problems: 2 } }, { type: 'render', result: 'drawn' }]);
    expect(viewerLive(two, '0.0.1')).toBe('Not valid: 2 problems. Drawn below.');
  });

  test('Cancel of the check job returns to empty; Cancel of the render keeps the verdict; neither sends an event', () => {
    expect(viewerStep(run(viewerStep, checking), { type: 'cancel' })).toEqual({ state: { name: 'empty' } });
    const t = viewerStep(run(viewerStep, [...checking, { type: 'verdict', verdict: { valid: true, problems: 0 } }]), { type: 'render', result: 'cancelled' });
    expect(t).toEqual({ state: { name: 'verdict-only', file: 'a.ofp.json', verdict: { valid: true, problems: 0 } } });
    // The verdict is still said, then why there is no drawing.
    expect(viewerLive(t.state, '0.0.1')).toBe(`Valid OFP 0.0.1 ${common.tooComplexToDraw}`);
  });

  test('Download SVG keeps the shown state through its failures, with a message', () => {
    let s = run(viewerStep, [...checking, { type: 'verdict', verdict: { valid: true, problems: 0 } }, { type: 'render', result: 'drawn' }]);
    s = run(viewerStep, [{ type: 'download-start' }], s);
    expect(viewerLive(s, '0.0.1')).toBe('Preparing the SVG…');
    s = run(viewerStep, [{ type: 'download-failed', why: 'timeout' }], s);
    expect(s).toMatchObject({ name: 'shown-valid', download: 'failed' });
    expect(viewerLive(s, '0.0.1')).toBe('The SVG could not be prepared. Try again.');
    s = run(viewerStep, [{ type: 'download-start' }, { type: 'download-failed', why: 'unreadable' }], s);
    expect(viewerLive(s, '0.0.1')).toBe('The file could not be read again. Choose it again.');
    s = run(viewerStep, [{ type: 'download-start' }, { type: 'download-done' }], s);
    expect(viewerLive(s, '0.0.1')).toBe('Valid. Drawn below.');
  });
});

describe('zoom', () => {
  test('In and Out step by 1.5, within 0.25 and 32 of fit; Fit is 1', () => {
    expect(nextScale(1, 'in')).toBe(1.5);
    expect(nextScale(1.5, 'out')).toBe(1);
    expect(nextScale(30, 'in')).toBe(MAX_SCALE);
    expect(nextScale(0.3, 'out')).toBe(MIN_SCALE);
    expect(nextScale(7, 'fit')).toBe(1);
  });

  test("the drawing point at the box's centre stays where it is", () => {
    const box = { scrollLeft: 100, scrollTop: 40, clientWidth: 400, clientHeight: 300 };
    const next = scrollFor(box, 2, 3);
    const before = { x: (box.scrollLeft + 200) / 2, y: (box.scrollTop + 150) / 2 };
    const after = { x: (next.scrollLeft + 200) / 3, y: (next.scrollTop + 150) / 3 };
    expect(Math.abs(after.x - before.x)).toBeLessThan(1e-9);
    expect(Math.abs(after.y - before.y)).toBeLessThan(1e-9);
  });
});

test('a failure before any verdict is announced as the check failing, after one as the drawing failing', () => {
  expect(viewerLive({ name: 'render-failed', file: 'f', link: null }, '0.0.1')).toBe(common.viewerBug);
  expect(viewerLive({ name: 'render-failed', file: 'f', verdict: { valid: true, problems: 0 }, link: null }, '0.0.1')).toBe(common.rendererBug);
});
