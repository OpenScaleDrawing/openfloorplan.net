// Move one converter pin, following versions:record: the new pin is checked by
// a full fetch-converters run against a temporary copy of converters.json, and
// converters.json is written only if that run passed.
//
//   bun scripts/converters-record.mjs <component> <full commit sha> [--allow-unmerged-pins]
//
// --allow-unmerged-pins records a pin that is not on main yet (a branch under
// review); the production build still refuses it.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { COMPONENTS } from './lib/converters.mjs';

const args = process.argv.slice(2);
const allowUnmerged = args.includes('--allow-unmerged-pins');
const i = args.indexOf('--config');
const configFile = resolve(i >= 0 ? args.splice(i, 2)[1] : 'converters.json');
const [component, commit] = args.filter((a) => !a.startsWith('--'));
if (!COMPONENTS.includes(component) || !/^[0-9a-f]{40}$/.test(commit ?? '')) {
  console.error(`usage: converters:record <${COMPONENTS.join('|')}> <full commit sha> [--allow-unmerged-pins]`);
  process.exit(2);
}

const text = readFileSync(configFile, 'utf8');
const config = JSON.parse(text);
config[component].commit = commit;
const next = `${JSON.stringify(config, null, 2)}\n`;
const dir = mkdtempSync(join(tmpdir(), 'converters-record-'));
const trial = join(dir, 'converters.json');
writeFileSync(trial, next);
const r = spawnSync(process.execPath, [resolve(import.meta.dir, 'fetch-converters.mjs'), '--config', trial, ...(allowUnmerged ? ['--allow-unmerged-pins'] : [])], { stdio: 'inherit', env: process.env });
rmSync(dir, { recursive: true, force: true });
if (r.status !== 0) {
  console.error(`converters-record: ${component} not recorded; ${configFile} is unchanged`);
  process.exit(1);
}
writeFileSync(configFile, next);
console.log(`converters-record: ${component} at ${commit.slice(0, 7)} recorded in ${configFile}`);
