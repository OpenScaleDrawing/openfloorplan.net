import { describe, expect, test } from 'bun:test';
import { decodeText, detect, detectText, detectZip, xmlRootName } from '../../src/app/detect.ts';

const enc = (s) => new TextEncoder().encode(s);
const noZip = () => { throw new Error('not a zip'); };

const ofp01 = {
  openfloorplan: '0.0.1',
  walls: [{ id: 'w1', start: [0, 0], end: [4, 0], leftWidth: 0.1, rightWidth: 0.1 }],
};

describe('JSON detection', () => {
  test('an OFP file is OFP', () => {
    expect(detectText(JSON.stringify(ofp01)).format).toBe('ofp');
  });

  test('one leading BOM is stripped, before OFP and before SimpleDraw', () => {
    expect(detect(enc(`\uFEFF${JSON.stringify(ofp01)}`), noZip).format).toBe('ofp');
    const sd = { width: 10, height: 8, data: { points: [] } };
    expect(detect(enc(`\uFEFF${JSON.stringify(sd)}`), noZip).format).toBe('simpledraw');
    // A second BOM is part of the text, so the text is not JSON.
    expect(detect(enc(`\uFEFF\uFEFF${JSON.stringify(sd)}`), noZip).format).toBe('none');
  });

  test('invalid UTF-8 is decoded non-fatally', () => {
    expect(decodeText(new Uint8Array([0x61, 0xff, 0x62]))).toBe('a\uFFFDb');
  });

  test('OpenCalque by its format mark', () => {
    expect(detectText('{"format":"opencalque","version":18,"nodes":{}}').format).toBe('opencalque');
  });

  test('Gridsnap by its version and its floors, each with walls', () => {
    const gs = { version: 30, projectName: 'P', floors: [{ name: 'G', walls: [] }] };
    expect(detectText(JSON.stringify(gs)).format).toBe('gridsnap');
    for (const v of [{ floors: gs.floors }, { ...gs, version: '30' }, { ...gs, floors: [] }, { ...gs, floors: [{}] }, { ...gs, floors: {} }, { ...gs, floors: [null] }]) {
      expect(detectText(JSON.stringify(v)).format).toBe('none');
    }
    expect(detectText(JSON.stringify({ ...gs, openfloorplan: '0.0.1' })).format).toBe('ofp');
  });

  test('SimpleDraw needs a data object, numeric width and height, and no openfloorplan key', () => {
    expect(detectText('{"data":{},"width":1,"height":2}').format).toBe('simpledraw');
    expect(detectText('{"data":{}}').format).toBe('none');
    expect(detectText('{"data":{},"width":"1","height":2}').format).toBe('none');
    expect(detectText('{"data":[],"width":1,"height":2}').format).toBe('none');
    // An openfloorplan key that is not text makes it OFP-like instead.
    expect(detectText('{"data":{},"width":1,"height":2,"openfloorplan":1}')).toMatchObject({ format: 'ofp-like', hint: 'version-not-text' });
  });

  test('hint (a): a version that is not text, of any type including null', () => {
    for (const v of [1, null, true, [], {}]) {
      expect(detectText(JSON.stringify({ ...ofp01, openfloorplan: v }))).toMatchObject({ format: 'ofp-like', hint: 'version-not-text' });
    }
  });

  test('hint (b): no version on an OFP-shaped object', () => {
    const { openfloorplan, ...noVersion } = ofp01;
    expect(detectText(JSON.stringify(noVersion))).toMatchObject({ format: 'ofp-like', hint: 'no-version' });
    // A view list is an OFP-only mark too.
    expect(detectText(JSON.stringify({ rooms: [{ id: 'r' }], views: [] }))).toMatchObject({ hint: 'no-version' });
    expect(detectText(JSON.stringify({ levels: [{ id: 'g' }], defaultView: 'v' }))).toMatchObject({ hint: 'no-version' });
  });

  test('none of the formats: {}, {"data":{}}, GeoJSON, package.json, GraphQL-shaped JSON', () => {
    const none = [
      {},
      { data: {} },
      { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'a', geometry: { type: 'Point', coordinates: [0, 0] } }] },
      { name: 'x', version: '1.0.0', dependencies: {} },
      { data: { walls: [{ id: 'w' }] } },
      // Lists with ids but no OFP-only mark.
      { walls: [{ id: 'w', start: 'a', end: 'b' }] },
      { rooms: [{ id: 'r' }] },
      // A list with an entry that is not an object with an id.
      { walls: [{ id: 'w', start: [0, 0], end: [1, 0] }, 3] },
      [1, 2],
      'text',
    ];
    for (const v of none) expect(detectText(JSON.stringify(v)).format).toBe('none');
  });

  test('text that is neither JSON nor Sweet Home 3D XML', () => {
    expect(detectText('hello')).toEqual({ format: 'none', reason: 'not-json' });
    expect(detectText('<?xml version="1.0"?><svg/>')).toEqual({ format: 'none', reason: 'not-json' });
  });
});

describe('XML and zips', () => {
  test('XML whose root is home is Sweet Home 3D', () => {
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE home>\n<!-- saved -->\n<home version="7400"><wall/></home>';
    expect(xmlRootName(xml)).toBe('home');
    expect(detectText(xml)).toMatchObject({ format: 'sweethome3d', container: 'xml' });
    expect(detect(enc(`\uFEFF${xml}`), noZip)).toMatchObject({ format: 'sweethome3d', container: 'xml' });
  });

  test("a zip's marks", () => {
    expect(detectZip(['Home.xml', 'Home', 'ContentDigests', '0'])).toEqual({ format: 'sweethome3d', container: 'zip' });
    expect(detectZip(['Home', 'ContentDigests'])).toEqual({ format: 'old-sweethome3d' });
    expect(detectZip(['document.json', 'images/a.png'])).toEqual({ format: 'gridsnap-bundle' });
    expect(detectZip(['document.json', 'a.ofp.json'])).toEqual({ format: 'ofp-package' });
    expect(detectZip(['plan/', 'plan/a.ofp.json'])).toEqual({ format: 'ofp-package' });
    expect(detectZip(['a.txt'])).toEqual({ format: 'none', reason: 'unrecognised' });
    // A directory named Home.xml is not the entry.
    expect(detectZip(['Home.xml/'])).toEqual({ format: 'none', reason: 'unrecognised' });
  });

  test('a zip goes to the lister; one it cannot read is unreadable', () => {
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);
    let listed = 0;
    expect(detect(zip, () => { listed++; return ['Home.xml']; })).toEqual({ format: 'sweethome3d', container: 'zip' });
    expect(listed).toBe(1);
    expect(detect(zip, noZip)).toEqual({ format: 'none', reason: 'unreadable-zip' });
  });
});
