// The adapters against the converters' report shapes as the plan states them.
// The shapes here are literals; the same assertions run against the staged
// converters' real output in the pipeline tests.
import { describe, expect, test } from 'bun:test';
import { labsStep } from '../../src/app/report/adapters/labs.ts';
import { NOT_DRAWN_ROWS, RENDERER_ARRAYS, rendererList } from '../../src/app/report/adapters/renderer.ts';
import { lineEntries, simpledrawExportStep as exportStep, simpledrawImportStep as importStep } from '../../src/app/report/adapters/simpledraw.ts';

// A stand-in for the converter's vocabulary; the pipeline tests use the real one.
const SD_LOST = 'Lost';
const SD_KEPT = 'Kept';
const SD_REPAIRED = 'Repaired';
const SD_CHANGED = 'Changed';
const SD_CHANGED_WHERE = 'Changed where';
const V = {
  exportSections: [SD_LOST, SD_KEPT],
  changedSection: SD_CHANGED_WHERE,
  importSections: [SD_REPAIRED, SD_LOST, SD_CHANGED],
  changedKeys: new Set(['join to a wall kept whole', 'dimension at a join to a wall kept whole']),
  headerId: '(header)',
};
const simpledrawExportStep = (r) => exportStep(r, V);
const simpledrawImportStep = (r) => importStep(r, V);
import { MalformedResult } from '../../src/app/report/shape.ts';

const exportReport = (lost, kept) => ({
  direction: 'export',
  opening: [],
  sections: [
    { title: SD_LOST, ...lost },
    { title: SD_KEPT, ...kept },
  ],
});

describe('SimpleDraw export', () => {
  test('Lost is lost; Kept is appOnly(simpledraw), except the best-effort change keys', () => {
    const step = simpledrawExportStep(exportReport(
      { lines: [{ text: '2 curves', ids: ['c1', 'c2'] }], keys: ['curves'] },
      {
        lines: [
          { text: '1 wall with dimension', ids: ['l1'] },
          { text: '1 wall at a join to a wall kept whole', ids: ['l2'] },
          { text: '1 dimension at a join', ids: ['l2.secondary'] },
        ],
        keys: ['wall-dimension', 'join to a wall kept whole', 'dimension at a join to a wall kept whole'],
      },
    ));
    expect(step).toMatchObject({ from: 'simpledraw', to: 'ofp', converter: 'simpledraw', complete: true });
    expect(step.incomplete).toBeUndefined();
    expect(step.entries.map((e) => [e.kind, e.elementId, e.app])).toEqual([
      ['lost', 'c1', undefined], ['lost', 'c2', undefined],
      ['appOnly', 'l1', 'simpledraw'], ['changed', 'l2', undefined], ['changed', 'l2.secondary', undefined],
    ]);
    expect(step.entries[0].group).toBe('2 curves');
  });

  test('a best-effort export with all three sections: the third maps by key to changed, never by position', () => {
    const r = exportReport({ lines: [{ text: 'gone', ids: ['c1'] }], keys: ['curves'] }, { lines: [{ text: 'kept', ids: ['k1'] }], keys: ['kept whole: curve'] });
    r.sections.push({ title: SD_CHANGED_WHERE, lines: [{ text: 'join', ids: ['w1'] }, { text: 'dim', ids: ['w1.secondary'] }], keys: ['join to a wall kept whole', 'dimension at a join to a wall kept whole'], fileLevel: [false, false] });
    const step = simpledrawExportStep(r);
    expect(step.entries.map((e) => [e.kind, e.elementId])).toEqual([['lost', 'c1'], ['appOnly', 'k1'], ['changed', 'w1'], ['changed', 'w1.secondary']]);
    expect(step.complete).toBe(true);
    // The same report with only two sections is complete too.
    expect(simpledrawExportStep(exportReport({ lines: [], keys: [] }, { lines: [{ text: 'kept', ids: ['k1'] }], keys: ['x'] })).complete).toBe(true);
  });

  test('every line of every section gets its key; a section with keys aligned to its lines is complete', () => {
    const step = simpledrawExportStep(exportReport({ lines: [], keys: [] }, { lines: [{ text: 'x', ids: ['a'] }], keys: ['item'] }));
    expect(step.entries[0].key).toBe('item');
    expect(step.complete).toBe(true);
  });

  test('(header) gives a file-level entry; a line with no ids gives one file-level entry', () => {
    expect(lineEntries({ kind: 'appOnly' }, { text: 'header colour', ids: ['(header)'] }, false, '(header)'))
      .toEqual([{ kind: 'appOnly', fileLevel: true, text: 'header colour', group: 'header colour' }]);
    expect(lineEntries({ kind: 'lost' }, { text: 'the file name' }, false, '(header)'))
      .toEqual([{ kind: 'lost', fileLevel: true, text: 'the file name' }]);
  });

  test("the file-level flag: one file-level entry as well as one per id; never two file-level entries", () => {
    // Sample 15's 3D-detail line, with the header folded on as a suffix.
    const line = { text: '1 item with 3D detail … and the unit handle colour', ids: ['i1'] };
    expect(lineEntries({ kind: 'appOnly' }, line, true, '(header)').map((e) => e.elementId ?? 'file')).toEqual(['i1', 'file']);
    // A drawing whose only 3D detail is the header colour: exactly one entry.
    expect(lineEntries({ kind: 'appOnly' }, { text: 'the unit handle colour', ids: ['(header)'] }, true, '(header)')).toHaveLength(1);
    expect(lineEntries({ kind: 'appOnly' }, { text: 'x', ids: ['(header)', 'i1'] }, true, '(header)').filter((e) => e.fileLevel)).toHaveLength(1);
  });

  test('the flag is read from the parallel fileLevel array', () => {
    const step = simpledrawExportStep(exportReport(
      { lines: [], keys: [] },
      { lines: [{ text: 'detail', ids: ['i1'] }], keys: ['item-3d'], fileLevel: [true] },
    ));
    expect(step.entries.map((e) => e.elementId ?? 'file')).toEqual(['i1', 'file']);
  });

  test('a section with no keys, or a line with no key, is kept and counted, and the step is incomplete', () => {
    const noKeys = simpledrawExportStep(exportReport({ lines: [{ text: 'x', ids: ['a'] }] }, { lines: [] }));
    expect(noKeys.entries).toHaveLength(1);
    expect(noKeys).toMatchObject({ complete: false, incomplete: 'converter-incomplete' });
    const emptyKey = simpledrawExportStep(exportReport({ lines: [{ text: 'x', ids: ['a'] }], keys: [''] }, { lines: [] }));
    expect(emptyKey.incomplete).toBe('converter-incomplete');
    const misaligned = simpledrawExportStep(exportReport({ lines: [{ text: 'x', ids: ['a'] }, { text: 'y' }], keys: ['k'] }, { lines: [] }));
    expect(misaligned.entries).toHaveLength(2);
    expect(misaligned.incomplete).toBe('converter-incomplete');
  });

  test('an unknown section is kept as changed, and the step is incomplete', () => {
    const r = exportReport({ lines: [], keys: [] }, { lines: [], keys: [] });
    r.sections.push({ title: 'Something new', lines: [{ text: 'z', ids: ['q'] }], keys: ['new'] });
    const step = simpledrawExportStep(r);
    expect(step.entries).toEqual([{ kind: 'changed', key: 'new', elementId: 'q', text: 'z', group: 'z' }]);
    expect(step.incomplete).toBe('converter-incomplete');
  });
});

describe('SimpleDraw import', () => {
  const importReport = (sections, opening = []) => ({ direction: 'import', opening, sections });

  test('Repaired and Changed are changed, Lost is lost, opening lines are file-level information', () => {
    const step = simpledrawImportStep(importReport([
      { title: SD_REPAIRED, lines: [{ text: 'id repaired', ids: ['a b'] }], keys: ['id-repair'] },
      { title: SD_LOST, lines: [{ text: 'stairs', ids: ['s1'] }], keys: ['stairs'] },
      { title: SD_CHANGED, lines: [{ text: 'canvas view properties', ids: ['views/0/extensions'] }], keys: ['canvas-view-properties'] },
    ], ['canvas from view v']));
    expect(step).toMatchObject({ from: 'ofp', to: 'simpledraw', complete: true });
    expect(step.entries.map((e) => [e.kind, e.elementId ?? 'file'])).toEqual([
      ['info', 'file'], ['changed', 'a b'], ['lost', 's1'], ['changed', 'views/0/extensions'],
    ]);
  });

  test('lines keyed other-extensions or file-extensions are dropped, by key and not by wording', () => {
    const step = simpledrawImportStep(importReport([
      { title: SD_LOST, lines: [
        { text: 'extension data of opencalque: not converted', ids: ['w1', 'w2'] },
        { text: 'file extension data', ids: ['(header)'] },
        { text: 'extension data of opencalque: not converted', ids: ['w3'] },
      ], keys: ['other-extensions', 'file-extensions', 'walls'] },
    ]));
    expect(step.entries.map((e) => e.elementId)).toEqual(['w3']);
    expect(step.complete).toBe(true);
  });
});

describe('OpenCalque and Sweet Home 3D', () => {
  const entries = [
    { kind: 'lost', elementId: 'w1', text: 'left out' },
    { kind: 'appOnly', app: 'opencalque', fileLevel: true, text: 'OpenCalque data' },
    { kind: 'lost', elementId: 'w2', text: 'extension data of simpledraw: not converted', key: 'other-extensions' },
  ];

  test('entries pass through; to OFP the loss link is kept for an incomplete step', () => {
    const step = labsStep('opencalque', 'ofp', 'opencalque', { entries, complete: false, warnings: [] }, 'https://x/#y');
    expect(step.entries).toHaveLength(3);
    expect(step).toMatchObject({ complete: false, incomplete: 'converter-incomplete', lossesUrl: 'https://x/#y' });
  });

  test('from OFP, foreign-extension entries are dropped by key', () => {
    const step = labsStep('ofp', 'opencalque', 'opencalque', { entries, complete: true, warnings: [] }, 'https://x/#y');
    expect(step.entries.map((e) => e.elementId ?? 'file')).toEqual(['w1', 'file']);
    expect(step.complete).toBe(true);
    expect(step.lossesUrl).toBeUndefined();
  });

  test('best effort: an incomplete step with warnings is flagged best-effort', () => {
    const step = labsStep('opencalque', 'ofp', 'opencalque', { entries: [], complete: false, warnings: [{ kind: 'newer-format', version: 19, known: 18 }] });
    expect(step).toMatchObject({ incomplete: 'best-effort', warnings: [{ kind: 'newer-format', version: 19, known: 18 }] });
  });

  test('an unknown kind is kept as changed, and the step is incomplete', () => {
    const step = labsStep('sweethome3d', 'ofp', 'sweethome3d', { entries: [{ kind: 'weird', elementId: 'a', text: 't' }], complete: true });
    expect(step.entries[0].kind).toBe('changed');
    expect(step).toMatchObject({ complete: false, incomplete: 'converter-incomplete' });
  });

  test('a malformed result is a converter bug', () => {
    for (const r of [
      null, {}, { entries: [], complete: 'yes' }, { entries: {}, complete: true },
      { entries: [{ kind: 'lost', text: 't' }], complete: true },
      { entries: [{ kind: 'lost', elementId: 3, text: 't' }], complete: true },
      { entries: [{ kind: 'lost', fileLevel: false, text: 't' }], complete: true },
      { entries: [], complete: true, warnings: [{ kind: 'other' }] },
    ]) {
      expect(() => labsStep('opencalque', 'ofp', 'opencalque', r)).toThrow(MalformedResult);
    }
  });
});

describe('renderer list', () => {
  const e = (row, id) => ({ row, id, message: `${row} ${id}` });
  const report = (over = {}) => ({
    version: '0.0.1', repaired: [], dropped: [], notDrawn: [], images: [], limits: [], layout: [], rendererFaults: [], ...over,
  });

  test("the table's arrays are exactly the renderer report's arrays", () => {
    const arrays = Object.entries(report()).filter(([, v]) => Array.isArray(v)).map(([k]) => k).sort();
    expect(Object.keys(RENDERER_ARRAYS).sort()).toEqual(arrays);
    expect(Object.keys(NOT_DRAWN_ROWS).sort()).toEqual(['fallback', 'not-drawn']);
  });

  test('grouped and counted by (array, row)', () => {
    const list = rendererList(report({
      repaired: [e('version', 'a')],
      dropped: [e('duplicate-id', 'b'), e('not-an-element', 'c')],
      notDrawn: [e('not-drawn', 'd'), e('fallback', 'f')],
      images: [e('image', 'g')],
      limits: [e('limit', 'h')],
      layout: [e('layout', 'i')],
      rendererFaults: [e('renderer-bug', 'j')],
    }));
    expect(list.groups.leftOut.map((x) => x.id)).toEqual(['b', 'c', 'd', 'g']);
    expect(list.groups.limits.map((x) => x.id)).toEqual(['h']);
    expect(list.groups.drawnSimply.map((x) => x.id)).toEqual(['f']);
    expect(list.groups.layout.map((x) => x.id)).toEqual(['i']);
    expect(list.faults.map((x) => x.id)).toEqual(['j']);
    expect(list.count).toBe(5);
    expect(list.atLeast).toBe(false);
  });

  test('an unknown array, or an unknown notDrawn row, is left out, counted, and makes the count "at least"', () => {
    expect(rendererList(report({ somethingNew: [e('x', 'a')] }))).toMatchObject({ count: 1, atLeast: true });
    const odd = rendererList(report({ notDrawn: [e('symbol', 'b')] }));
    expect(odd).toMatchObject({ count: 1, atLeast: true });
    expect(odd.groups.leftOut[0].id).toBe('b');
  });
});
