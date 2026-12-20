// Stage the pinned converter sources for the in-browser app (see
// scripts/lib/converters.mjs and DESIGN-NOTES "Converter pins").
//
//   bun scripts/fetch-converters.mjs [--allow-unmerged-pins] [--config <converters.json>]
//
// Local stores: OFP_REPO_DIR, OFP_CONVERTERS_REPO_DIR, OFP_LABS_REPO_DIR.
// Otherwise each pinned commit is fetched from GitHub by its SHA.
import { resolve } from 'node:path';
import { buildMode } from '../src/data/mode.mjs';
import { toolsDir, versionsFile } from '../src/data/paths.mjs';
import { ConvertersError, fetchConverters, readConfig } from './lib/converters.mjs';

const args = process.argv.slice(2);
const allowUnmerged = args.includes('--allow-unmerged-pins');
const i = args.indexOf('--config');
const configFile = resolve(i >= 0 ? args[i + 1] : 'converters.json');
const strict = buildMode() === 'production' || process.env.WORKERS_CI_BRANCH === 'main';

try {
  fetchConverters({
    config: readConfig(configFile),
    toolsDir,
    versionsFile,
    siteRoot: process.cwd(),
    strict,
    allowUnmerged,
  });
} catch (e) {
  if (!(e instanceof ConvertersError)) throw e;
  console.error(`fetch-converters: FAIL: ${e.message}`);
  process.exit(1);
}
