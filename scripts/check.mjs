// The build: every step must pass, in order. Cloudflare runs this as the
// build command. dist/.check-passed is removed first and written last; the
// deploy and preview commands can be gated on it, so a failed check uploads
// nothing even if Cloudflare ran the deploy step anyway.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { outDir } from '../src/data/paths.mjs';

const marker = join(outDir, '.check-passed');
rmSync(marker, { force: true });

console.log(`check: WORKERS_CI=${process.env.WORKERS_CI ?? '(unset)'} WORKERS_CI_BRANCH=${process.env.WORKERS_CI_BRANCH ?? '(unset)'}`);

const bun = process.execPath;
// The converters are staged and the app built before the tests, which run the
// app's engine on real inputs and check that it is fresh.
const steps = [
  ['fetch converters', [bun, 'scripts/fetch-converters.mjs']],
  ['build app', [bun, 'scripts/build-app.mjs']],
  ['fetch demo examples', [bun, 'scripts/fetch-demo-examples.mjs']],
  ['unit tests and fixture', [bun, 'test', '--timeout', '120000']],
  ['fetch versions', [bun, 'scripts/fetch-versions.mjs']],
  ['type check', [bun, 'x', 'astro', 'check']],
  ['build', [bun, 'x', 'astro', 'build']],
  ['edge files', [bun, 'scripts/write-edge-files.mjs']],
  ['verify output', [bun, 'scripts/verify-dist.mjs']],
];

for (const [name, [cmd, ...args]] of steps) {
  console.log(`\ncheck: ${name}`);
  try {
    execFileSync(cmd, args, { stdio: 'inherit' });
  } catch {
    console.error(`\ncheck: FAIL at "${name}"`);
    process.exit(1);
  }
}

mkdirSync(outDir, { recursive: true });
writeFileSync(marker, '');
console.log('\ncheck: pass');
