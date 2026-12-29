// Build a preview of the site and run the browser tests against it.
//
//   bun scripts/e2e.mjs [playwright test arguments]
//
// The preview build is the one a Cloudflare Preview makes (WORKERS_CI=1 on a
// branch other than the production branch), where an unmerged pin is a warning.
// Local stores (OFP_REPO_DIR, OFP_CONVERTERS_REPO_DIR, OFP_LABS_REPO_DIR) are
// passed through.
import { execFileSync } from 'node:child_process';

const bun = process.execPath;
const env = { ...process.env, WORKERS_CI: '1', WORKERS_CI_BRANCH: 'e2e-preview' };
const steps = [
  ['fetch converters', [bun, 'scripts/fetch-converters.mjs']],
  ['build app', [bun, 'scripts/build-app.mjs']],
  ['fetch demo examples', [bun, 'scripts/fetch-demo-examples.mjs']],
  ['fetch versions', [bun, 'scripts/fetch-versions.mjs']],
  ['build', [bun, 'x', 'astro', 'build']],
  ['edge files', [bun, 'scripts/write-edge-files.mjs']],
  ['verify output', [bun, 'scripts/verify-dist.mjs']],
  ['browser tests', [bun, 'x', 'playwright', 'test', ...process.argv.slice(2)]],
];
for (const [name, [cmd, ...args]] of steps) {
  console.log(`\ne2e: ${name}`);
  try {
    execFileSync(cmd, args, { stdio: 'inherit', env });
  } catch {
    console.error(`\ne2e: FAIL at "${name}"`);
    process.exit(1);
  }
}
console.log('\ne2e: pass');
