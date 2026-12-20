// The engine as the site's tests reach it: the test bundle built by
// build-app, checked fresh against its recorded inputs first. A missing or
// stale bundle fails; it never skips.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkFresh } from '../scripts/lib/app-build.mjs';
import { repoRoot } from './helpers.mjs';

export const toolsDir = process.env.OFP_TOOLS_DIR || join(repoRoot, '.tools');
export const testInputs = join(toolsDir, 'converters-test');

export async function loadPipeline () {
  checkFresh(repoRoot, toolsDir);
  return import(join(toolsDir, 'app-test', 'pipeline.mjs'));
}

export const pins = () => Object.fromEntries(
  JSON.parse(readFileSync(join(toolsDir, 'pins.json'), 'utf8')).map((p) => [p.component, { commit: p.commit, short: p.short }]),
);

export const bytesOf = (s) => new TextEncoder().encode(typeof s === 'string' ? s : JSON.stringify(s));
export const read = (...p) => new Uint8Array(readFileSync(join(testInputs, ...p)));
export const readJson = (...p) => JSON.parse(readFileSync(join(testInputs, ...p), 'utf8'));
export const example = (name) => readJson('spec', 'examples', name);
export const sdSample = (name) => read('simpledraw', 'test', 'fixtures', 'simpledraw', 'samples', name);

/** A stored (uncompressed) zip of the given entries; a name ending in / is a directory. */
export function storedZip (entries) {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of entries) {
    const n = enc.encode(name);
    const data = typeof content === 'string' ? enc.encode(content) : content;
    const crc = Bun.hash.crc32(data) >>> 0;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(8, 0, true);
    local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
    local.setUint16(26, n.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, n.length, true); c.setUint32(38, name.endsWith('/') ? 0x10 : 0, true); c.setUint32(42, offset, true);
    parts.push(new Uint8Array(local.buffer), n, data);
    central.push(new Uint8Array(c.buffer), n);
    offset += 30 + n.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return Uint8Array.from(Buffer.concat([...parts, ...central, new Uint8Array(end.buffer)]));
}

/** A zip whose Home.xml is deflated: a small file that unpacks to a large one. */
export function deflatedZip (name, data) {
  const enc = new TextEncoder();
  const n = enc.encode(name);
  const packed = Bun.deflateSync(data);
  const crc = Bun.hash.crc32(data) >>> 0;
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(8, 8, true);
  local.setUint32(14, crc, true); local.setUint32(18, packed.length, true); local.setUint32(22, data.length, true);
  local.setUint16(26, n.length, true);
  const c = new DataView(new ArrayBuffer(46));
  c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(10, 8, true);
  c.setUint32(16, crc, true); c.setUint32(20, packed.length, true); c.setUint32(24, data.length, true);
  c.setUint16(28, n.length, true); c.setUint32(42, 0, true);
  const cdSize = 46 + n.length;
  const offset = 30 + n.length + packed.length;
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, 1, true); end.setUint16(10, 1, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return Uint8Array.from(Buffer.concat([new Uint8Array(local.buffer), n, packed, new Uint8Array(c.buffer), n, new Uint8Array(end.buffer)]));
}

/** Every value of an attribute in an SVG string. */
export const attrValues = (svg, attr) => [...svg.matchAll(new RegExp(`\\s${attr}="([^"]*)"`, 'g'))].map((m) => m[1]);
