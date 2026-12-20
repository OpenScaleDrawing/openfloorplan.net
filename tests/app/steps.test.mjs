// A step's report on the page: every group under its kind's heading, the
// converter's own headings within the kind.
import { expect, test } from 'bun:test';
import { entryLine, stepOutline } from '../../src/app/ui/steps.ts';
import { viewerDetection } from '../../src/app/ui/viewer.ts';
import { runningConverter } from '../../src/app/ui/converter.ts';
import { common } from '../../src/app/copy/common.ts';

const g = (kind, group, n = 1) => ({ kind, ...(group ? { group } : {}), entries: { count: n, first: [] } });

test('each group sits under its kind; a converter heading is a sub-heading, never the only heading', () => {
  const outline = stepOutline([g('lost', 'views'), g('lost', undefined), g('changed', 'wall reference line side'), g('info', 'note')]);
  expect(outline.map((k) => k.kind)).toEqual(['lost', 'changed', 'info']);
  expect(outline[0].groups.map((x) => x.group)).toEqual([undefined, 'views']);
  expect(outline[1].groups.map((x) => x.group)).toEqual(['wall reference line side']);
});

test('entries with no heading of their own come first in their kind, under no other group\'s heading', () => {
  const outline = stepOutline([g('changed', 'item vendor'), g('changed', undefined, 2), g('changed', 'reference line')]);
  expect(outline[0].groups.map((x) => x.group)).toEqual([undefined, 'item vendor', 'reference line']);
});

test('a timeout or crash link goes to the converter of the step that was running', () => {
  expect(runningConverter({ from: 'simpledraw', to: 'opencalque', step: 1 })).toBe('simpledraw');
  expect(runningConverter({ from: 'simpledraw', to: 'opencalque', step: 2 })).toBe('opencalque');
  expect(runningConverter({ from: 'ofp', to: 'sweethome3d', step: 1 })).toBe('sweethome3d');
});

test('an entry line names its element once', () => {
  expect(entryLine({ elementId: 'w1', text: 'left out' })).toBe('w1: left out');
  expect(entryLine({ elementId: 'v', text: 'views (v): OpenCalque has no views of this kind' })).toBe('views (v): OpenCalque has no views of this kind');
  expect(entryLine({ text: 'the file name' })).toBe('the file name');
});

test('an old Sweet Home 3D file on the viewer is refused with its own message, not sent to the converter', () => {
  expect(viewerDetection({ format: 'old-sweethome3d' }, {})).toEqual({ type: 'refuse', reason: common.oldSweetHome3d });
});
