// Stage the plans the Examples page shows, from demo-examples.json, under
// <toolsDir>/demo-examples/ (see fetchDemoExamples in lib/converters.mjs).
//
//   bun scripts/fetch-demo-examples.mjs [--allow-unmerged-pins]
//
// Local store: OFP_REPO_DIR. Otherwise the pinned commit is fetched from GitHub.
import { resolve } from 'node:path';
import { buildMode } from '../src/data/mode.mjs';
import { toolsDir } from '../src/data/paths.mjs';
import { ConvertersError, fetchDemoExamples } from './lib/converters.mjs';

const allowUnmerged = process.argv.includes('--allow-unmerged-pins');
const strict = buildMode() === 'production' || process.env.WORKERS_CI_BRANCH === 'main';

try {
  fetchDemoExamples({ configFile: resolve('demo-examples.json'), toolsDir, strict, allowUnmerged });
} catch (e) {
  if (!(e instanceof ConvertersError)) throw e;
  console.error(`fetch-demo-examples: FAIL: ${e.message}`);
  process.exit(1);
}
