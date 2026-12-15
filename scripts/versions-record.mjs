// Add a published version to versions.json, or complete an entry, by hashing
// the publishable files at the given commit. This is the "add the version to
// the site's list" step of publishing; its diff is what gets reviewed.
//
//   bun scripts/versions-record.mjs <version> <commit> [--file <versions.json>]
//     [--repo <local checkout>] [--anchor <heading id>]
//
// Without --repo it clones the public OpenFloorPlan repo.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dataDir, versionsFile } from '../src/data/paths.mjs';
import { site } from '../src/site.mjs';
import { listFiles, openSource, publishable, readBlob, sha256 } from './lib/git-source.mjs';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const file = resolve(opt('--file') ?? versionsFile);
const repoDir = opt('--repo');
const anchor = opt('--anchor');
const [version, commit] = args;
if (!/^\d+\.\d+\.\d+$/.test(version ?? '') || !/^[0-9a-f]{40}$/.test(commit ?? '')) {
  console.error('usage: versions-record <version> <full commit sha> [--file f] [--repo dir] [--anchor id]');
  process.exit(2);
}

const src = openSource({
  repoDir: repoDir ? resolve(repoDir) : null,
  remoteUrl: site.specRepoGitUrl,
  cacheDir: resolve(dataDir, '.ofp-cache'),
  token: process.env.OFP_GITHUB_TOKEN,
});
let files;
try {
  const paths = publishable(listFiles(src, commit), version);
  if (!paths.length) throw new Error(`no publishable files at ${commit}`);
  files = Object.fromEntries(paths.map((p) => [p, sha256(readBlob(src, commit, p))]));
} finally {
  src.close();
}

const list = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
const entry = { version, commit, ...(anchor ? { anchor } : {}), files };
const i = list.findIndex((v) => v.version === version);
if (i >= 0) list[i] = { ...list[i], ...entry };
else list.push(entry);
list.sort((a, b) => a.version.localeCompare(b.version, undefined, { numeric: true }));
writeFileSync(file, JSON.stringify(list, null, 2) + '\n');
console.log(`versions-record: ${version} at ${commit.slice(0, 7)}: ${Object.keys(files).length} files recorded in ${file}`);
