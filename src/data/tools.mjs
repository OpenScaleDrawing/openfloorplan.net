// What the tool pages read at build time: the staged converter pins and the
// built app's manifest, from toolsDir (fetch-converters and build-app write
// them). A tool page cannot be built without them.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { toolsDir } from './paths.mjs';

const readJson = (file, what) => {
  if (!existsSync(file)) throw new Error(`${what} is missing (${file}): run fetch-converters and build-app first`);
  return JSON.parse(readFileSync(file, 'utf8'));
};

/**
 * @typedef {{ component: string, repo: string, commit: string, short: string, onMain: boolean }} Pin
 * @returns {Record<string, Pin>}
 */
export const toolPins = () =>
  Object.fromEntries(readJson(join(toolsDir, 'pins.json'), 'pins.json').map((p) => [p.component, p]));

/** @returns {{ entries: { converter: string, viewer: string, worker: string }, outputs: { path: string, role: string }[] }} */
export const toolManifest = () => readJson(join(toolsDir, 'app', 'manifest.json'), 'the app manifest');

/** Whether any pin is off its repo's main: a preview-only state the pages show. */
export const unmergedPins = () => Object.values(toolPins()).some((p) => !p.onMain);
