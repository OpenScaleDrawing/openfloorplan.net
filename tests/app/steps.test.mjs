// A step's report on the page: every group under its kind's heading, the
// converter's own headings within the kind.
import { expect, test } from 'bun:test';
import { entryLine, stepOutline } from '../../src/app/ui/steps.ts';
import { viewerDetection } from '../../src/app/ui/viewer.ts';
import { common } from '../../src/app/copy/common.ts';

const g = (kind, group, n = 1) => ({ kind, ...(group ? { group } : {}), entries: { count: n, first: [] } });

test('each group sits under its kind; a converter heading is a sub-heading, never the only heading', () => {
  const outline = stepOutline([g('lost', 'views'), g('lost', undefined), g('changed', 'wall reference line side'), g('info', 'note')]);
  expect(outline.map((k) => k.kind)).toEqual(['lost', 'changed', 'info']);
  expect(outline[0].groups.map((x) => x.group)).toEqual(['views', undefined]);
  expect(outline[1].groups.map((x) => x.group)).toEqual(['wall reference line side']);
});

test('an entry line names its element once', () => {
  expect(entryLine({ elementId: 'w1', text: 'left out' })).toBe('w1: left out');
  expect(entryLine({ elementId: 'v', text: 'views (v): OpenCalque has no views of this kind' })).toBe('views (v): OpenCalque has no views of this kind');
  expect(entryLine({ text: 'the file name' })).toBe('the file name');
});

test('an old Sweet Home 3D file on the viewer is refused with its own message, not sent to the converter', () => {
  expect(viewerDetection({ format: 'old-sweethome3d' }, {})).toEqual({ type: 'refuse', reason: common.oldSweetHome3d });
});
