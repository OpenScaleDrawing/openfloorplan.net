// The Examples page's data, made at build time: each plan staged from
// demo-examples.json (by fetch-converters), converted to every other format
// with the pinned converters, and drawn by the pinned renderer. The engine is
// the one the site's tests run (build-app's test bundle), checked fresh first,
// so a download is the file the Converters page makes from the same OFP file
// under the same name. Anything other than a clean result fails the build.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkFresh } from '../../scripts/lib/app-build.mjs';
import { fileFormat, fileFormats } from './file-formats.mjs';
import { toolsDir } from './paths.mjs';
import { toolPins } from './tools.mjs';

/**
 * @typedef {{ key: string, name: string, fileName: string, mime: string, bytes: Uint8Array,
 *   steps: any[], total: number, atLeast: boolean }} Download
 * @typedef {{ id: string, title: string, svg: string, downloads: Download[] }} DemoPlan
 */

/** @type {Promise<DemoPlan[]> | undefined} */
let cached;

/** @returns {Promise<DemoPlan[]>} */
export const demoPlans = () => (cached ??= build());

async function build() {
  const dir = join(toolsDir, 'demo-examples');
  if (!existsSync(dir)) throw new Error(`${dir} is missing: run fetch-converters first`);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  if (!files.length) throw new Error(`no demo examples staged in ${dir}`);
  checkFresh(process.cwd(), toolsDir);
  const p = await import(pathToFileURL(join(toolsDir, 'app-test', 'pipeline.mjs')).href);
  const pins = Object.fromEntries(Object.entries(toolPins()).map(([k, v]) => [k, { commit: v.commit, short: v.short }]));
  const ofp = fileFormat('ofp');

  const plans = [];
  for (const file of files) {
    const id = file.replace(/\.json$/, '');
    const fileName = `${id}${ofp.extension}`;
    const bytes = new Uint8Array(readFileSync(join(dir, file)));
    const text = new TextDecoder().decode(bytes);
    const detection = p.detectFile(bytes);
    if (detection.format !== 'ofp') throw new Error(`${file}: not read as an OFP file`);
    const drawn = p.renderPosted(text, null);
    if (drawn.kind !== 'drawn' || !drawn.svg) throw new Error(`${file}: the renderer did not draw it (${drawn.kind})`);
    /** @type {Download[]} */
    const downloads = [{ key: 'ofp', name: ofp.name, fileName, mime: ofp.mime, bytes, steps: [], total: 0, atLeast: false }];
    for (const f of fileFormats.filter((x) => x.key !== 'ofp')) {
      const r = await p.convertFile({ bytes, name: fileName, detection, to: f.key, pins });
      if (r.status !== 'done') throw new Error(`${file} to ${f.name}: ${r.status}: ${r.reason}`);
      downloads.push({ key: f.key, name: f.name, fileName: r.name, mime: r.mime, bytes: r.bytes, steps: r.steps, total: r.total, atLeast: r.atLeast });
    }
    const names = new Set(downloads.map((d) => d.fileName));
    if (names.size !== downloads.length) throw new Error(`${file}: two downloads share a name`);
    plans.push({ id, title: JSON.parse(text).metadata?.name ?? id, svg: drawn.svg, downloads });
  }
  return plans;
}
