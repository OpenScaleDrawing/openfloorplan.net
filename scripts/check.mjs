// Stub build: writes a placeholder page and reports which build this is.
// Deploy and preview commands run only if dist/.check-passed exists, so it
// is removed first and written last.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const marker = 'dist/.check-passed';
rmSync(marker, { force: true });

console.log(`WORKERS_CI=${process.env.WORKERS_CI ?? '(unset)'}`);
console.log(`WORKERS_CI_BRANCH=${process.env.WORKERS_CI_BRANCH ?? '(unset)'}`);

mkdirSync('dist', { recursive: true });
writeFileSync(
  'dist/index.html',
  '<!doctype html><html lang="en"><meta charset="utf-8"><title>Open Floor Plan</title><p>Open Floor Plan</p></html>\n',
);

// Keep the build's own files out of the uploaded site.
writeFileSync('dist/.assetsignore', '.check-passed\n.assetsignore\n');

writeFileSync(marker, '');
console.log('check: pass (stub)');
