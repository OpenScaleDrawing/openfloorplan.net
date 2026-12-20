// Schema errors in plain terms, from Ajv's error objects as it gives them
// without `verbose`. The same messages are checked against OFP's real checks
// in the pipeline tests.
import { describe, expect, test } from 'bun:test';
import { formatSchemaError, valueAt, where } from '../../src/app/checks-format.ts';

const doc = {
  openfloorplan: '0.0.2',
  metadata: { name: 'x' },
  walls: [{ id: 'g-w1', start: [0, 0] }, { start: [0, 0], end: [1, 0], kind: 'odd' }],
};

describe('plain terms', () => {
  test('a version const names the found and the expected version', () => {
    const e = { instancePath: '/openfloorplan', keyword: 'const', params: { allowedValue: '0.0.1' }, message: 'must be equal to constant' };
    expect(formatSchemaError(doc, e)).toBe('[[the file says OFP 0.0.2; this page checks 0.0.1]]');
  });

  test('an enum names the found value and the allowed values', () => {
    const e = { instancePath: '/walls/1/kind', keyword: 'enum', params: { allowedValues: ['interior', 'exterior'] } };
    expect(formatSchemaError(doc, e)).toBe('[[walls[1].kind is "odd"; it must be one of "interior", "exterior"]]');
  });

  test('a missing property, named by the element id', () => {
    const e = { instancePath: '/walls/0', keyword: 'required', params: { missingProperty: 'end' } };
    expect(formatSchemaError(doc, e)).toBe('[[walls/g-w1: end is missing]]');
  });

  test('the whole file, a type error, and anything else', () => {
    expect(where(doc, '')).toBe('the file');
    // No placeholder inside a placeholder.
    expect(formatSchemaError(doc, { instancePath: '', keyword: 'required', params: { missingProperty: 'openfloorplan' } })).toBe('[[the file: openfloorplan is missing]]');
    expect(formatSchemaError(doc, { instancePath: '/metadata/name', keyword: 'type', params: { type: 'number' } })).toBe('[[metadata.name must be number]]');
    expect(formatSchemaError(doc, { instancePath: '/walls/0/start', keyword: 'minItems', params: {}, message: 'must NOT have fewer than 2 items' }))
      .toBe('[[walls/g-w1.start: must NOT have fewer than 2 items]]');
  });

  test('value lookup by JSON pointer, with ~0 and ~1', () => {
    expect(valueAt({ 'a/b': { '~': 1 } }, '/a~1b/~0')).toEqual({ found: true, value: 1 });
    expect(valueAt(doc, '/walls/9')).toEqual({ found: false });
  });
});
