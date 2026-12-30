// One case per row of the converter page's outcome table, with each row's
// report link. Every converter-page error offers the link, refusals included,
// except a browser limitation.
import { describe, expect, test } from 'bun:test';
import { failureOfThrow, outcomeOf } from '../../src/app/outcomes.ts';
import { converterOffersLink } from '../../src/app/report-link.ts';

const rows = [
  // [failure, outcome, errorKind, repo]
  [{ source: 'page', reason: 'none' }, 'refused', 'refused', 'openfloorplan.net'],
  [{ source: 'page', reason: 'not-json' }, 'refused', 'refused', 'openfloorplan.net'],
  [{ source: 'page', reason: 'ofp-package' }, 'refused', 'refused', 'openfloorplan.net'],
  [{ source: 'page', reason: 'limit' }, 'refused', 'refused', 'openfloorplan.net'],
  [{ source: 'page', reason: 'unreadable' }, 'refused', 'refused', 'openfloorplan.net'],
  [{ source: 'page', reason: 'invalid-ofp' }, 'refused', 'refused', 'OpenFloorPlan'],
  [{ source: 'simpledraw-export', kind: 'refused', cause: 'load' }, 'refused', 'refused', 'ofp-converters'],
  [{ source: 'simpledraw-export', kind: 'refused', cause: 'size' }, 'refused', 'refused', 'ofp-converters'],
  [{ source: 'simpledraw-export', kind: 'refused', cause: 'ids' }, 'failed', 'not-convertible', 'ofp-converters'],
  [{ source: 'simpledraw-export', kind: 'refused', cause: 'types' }, 'failed', 'not-convertible', 'ofp-converters'],
  [{ source: 'simpledraw-export', kind: 'refused', cause: 'values' }, 'failed', 'not-convertible', 'ofp-converters'],
  [{ source: 'simpledraw-export', kind: 'refused', cause: 'not-converted' }, 'failed', 'converter-bug', 'ofp-converters'],
  [{ source: 'simpledraw-export', kind: 'write-check' }, 'failed', 'converter-bug', 'ofp-converters'],
  [{ source: 'simpledraw-export', kind: 'report' }, 'failed', 'converter-bug', 'ofp-converters'],
  ...['not-json', 'not-an-object', 'no-version', 'too-large', 'too-many-points'].map((kind) =>
    [{ source: 'simpledraw-import', kind }, 'refused', 'refused', 'ofp-converters']),
  [{ source: 'simpledraw-import', kind: 'value' }, 'failed', 'not-convertible', 'ofp-converters'],
  ...['converter-bug', 'report', 'unsettled'].map((kind) =>
    [{ source: 'simpledraw-import', kind }, 'failed', 'converter-bug', 'ofp-converters']),
  [{ source: 'opencalque-refused', direction: 'to-ofp' }, 'refused', 'refused', 'ofp-labs'],
  [{ source: 'opencalque-refused', direction: 'from-ofp' }, 'failed', 'converter-bug', 'ofp-labs'],
  ...['not-sh3d', 'damaged', 'old-sh3d', 'too-large'].map((error) =>
    [{ source: 'sweethome3d-read', error }, 'refused', 'refused', 'ofp-labs']),
  [{ source: 'converter-throw', converter: 'sweethome3d' }, 'failed', 'converter-bug', 'ofp-labs'],
  [{ source: 'gridsnap-refused' }, 'refused', 'refused', 'ofp-labs'],
  [{ source: 'converter-throw', converter: 'gridsnap' }, 'failed', 'converter-bug', 'ofp-labs'],
  [{ source: 'converter-throw', converter: 'opencalque' }, 'failed', 'converter-bug', 'ofp-labs'],
  [{ source: 'converter-throw', converter: 'simpledraw' }, 'failed', 'converter-bug', 'ofp-converters'],
  [{ source: 'timeout', converter: 'simpledraw' }, 'failed', 'timeout', 'ofp-converters'],
];

describe('outcome table', () => {
  for (const [failure, outcome, errorKind, repo] of rows) {
    test(`${JSON.stringify(failure)} → ${outcome}, link ${repo} ${errorKind}`, () => {
      expect(outcomeOf(failure)).toEqual({ outcome, link: { repo, errorKind } });
    });
  }

  test('a browser limitation is refused with no link', () => {
    for (const reason of ['browser-too-old', 'no-deflate-raw']) {
      expect(outcomeOf({ source: 'page', reason })).toEqual({ outcome: 'refused', link: null });
    }
    expect(converterOffersLink('browser-limit')).toBe(false);
    expect(converterOffersLink('error')).toBe(true);
  });
});

describe('throws are classified by class, never by wording', () => {
  class ConversionRefused extends Error {}
  class OpenCalqueToOfpRefused extends Error {}
  class OpenCalqueFromOfpRefused extends Error {}
  class GridsnapRefused extends Error {}
  class NotSh3d extends Error {}
  class OldSh3d extends Error {}
  class Damaged extends Error {}
  class TooLarge extends Error {}
  const classes = { ConversionRefused, OpenCalqueToOfpRefused, OpenCalqueFromOfpRefused, GridsnapRefused, NotSh3d, OldSh3d, Damaged, TooLarge };
  const withKind = (e, kind, cause) => Object.assign(e, { kind, cause });

  test('SimpleDraw export: kind and cause', () => {
    expect(failureOfThrow('simpledraw', 'to-ofp', withKind(new ConversionRefused('x'), 'refused', 'ids'), classes))
      .toEqual({ source: 'simpledraw-export', kind: 'refused', cause: 'ids' });
    // The same wording on another class is a converter bug.
    expect(failureOfThrow('simpledraw', 'to-ofp', withKind(new Error('x'), 'refused', 'ids'), classes))
      .toEqual({ source: 'converter-throw', converter: 'simpledraw' });
  });

  test('OpenCalque refusals by direction', () => {
    expect(failureOfThrow('opencalque', 'to-ofp', new OpenCalqueToOfpRefused(), classes)).toEqual({ source: 'opencalque-refused', direction: 'to-ofp' });
    expect(failureOfThrow('opencalque', 'from-ofp', new OpenCalqueFromOfpRefused(), classes)).toEqual({ source: 'opencalque-refused', direction: 'from-ofp' });
    // A refusal class of the other direction is not a refusal of this one.
    expect(failureOfThrow('opencalque', 'from-ofp', new OpenCalqueToOfpRefused(), classes)).toEqual({ source: 'converter-throw', converter: 'opencalque' });
  });

  test("Gridsnap's refusal, reading only", () => {
    expect(failureOfThrow('gridsnap', 'to-ofp', new GridsnapRefused(), classes)).toEqual({ source: 'gridsnap-refused' });
    expect(failureOfThrow('gridsnap', 'to-ofp', new Error('x'), classes)).toEqual({ source: 'converter-throw', converter: 'gridsnap' });
    expect(failureOfThrow('gridsnap', 'from-ofp', new GridsnapRefused(), classes)).toEqual({ source: 'converter-throw', converter: 'gridsnap' });
  });

  test("Sweet Home 3D's reader errors; any other throw is a converter bug", () => {
    expect(failureOfThrow('sweethome3d', 'to-ofp', new OldSh3d(), classes)).toEqual({ source: 'sweethome3d-read', error: 'old-sh3d' });
    expect(failureOfThrow('sweethome3d', 'to-ofp', new TooLarge(), classes)).toEqual({ source: 'sweethome3d-read', error: 'too-large' });
    expect(failureOfThrow('sweethome3d', 'to-ofp', new Damaged(), classes)).toEqual({ source: 'sweethome3d-read', error: 'damaged' });
    expect(failureOfThrow('sweethome3d', 'to-ofp', new NotSh3d(), classes)).toEqual({ source: 'sweethome3d-read', error: 'not-sh3d' });
    expect(failureOfThrow('sweethome3d', 'to-ofp', new Error('bad number'), classes)).toEqual({ source: 'converter-throw', converter: 'sweethome3d' });
  });
});
