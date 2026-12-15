// Fetch every published version of the format from the OpenFloorPlan repo,
// check it, and stage it for the build.
//
// For each entry in versions.json, in this order:
//   1. the tag v<version> must point at the recorded commit;
//   2. every publishable file must hash to its recorded value, with none
//      missing and none extra;
//   3. the schema's $id must be the address it is served at;
//   4. files are staged under generated/: raw files at their published
//      addresses, the spec as Markdown.
// Any failure exits non-zero naming what failed. An empty list, or a version
// yielding no files, is a failure too: a check that checks nothing must not
// pass.
//
// Source: OFP_REPO_DIR (a local checkout, read from its object store only),
// else a fresh clone of the public repo.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { dataDir, rawDir, specDir, versionsFile } from '../src/data/paths.mjs';
import { schemaUrl, site } from '../src/site.mjs';
import {
  compareHashes,
  listFiles,
  openSource,
  publishable,
  readBlob,
  sha256,
  tagCommit,
} from './lib/git-source.mjs';
import { readVersions, servedPath } from './lib/versions.mjs';

function fail(msg) {
  console.error(`fetch-versions: FAIL: ${msg}`);
  process.exit(1);
}

let versions;
try {
  versions = readVersions(versionsFile);
} catch (e) {
  fail(e.message);
}

const src = openSource({
  repoDir: process.env.OFP_REPO_DIR ? resolve(process.env.OFP_REPO_DIR) : null,
  remoteUrl: process.env.OFP_REPO_URL || site.specRepoGitUrl,
  cacheDir: resolve(dataDir, '.ofp-cache'),
  token: process.env.OFP_GITHUB_TOKEN,
});

try {
  rmSync(join(dataDir, 'generated'), { recursive: true, force: true });
  mkdirSync(rawDir, { recursive: true });
  mkdirSync(specDir, { recursive: true });

  for (const v of versions) {
    const tag = `v${v.version}`;
    const tagged = tagCommit(src, tag);
    if (tagged !== v.commit)
      fail(`tag ${tag} points at ${tagged ?? 'nothing'}, but version ${v.version} is recorded at ${v.commit}`);

    const paths = publishable(listFiles(src, v.commit), v.version);
    if (!paths.length) fail(`version ${v.version}: no publishable files at ${v.commit}`);

    const blobs = Object.fromEntries(paths.map((p) => [p, readBlob(src, v.commit, p)]));
    const hashes = Object.fromEntries(Object.entries(blobs).map(([p, b]) => [p, sha256(b)]));
    const problems = compareHashes(v.files, hashes);
    if (problems.length) fail(`version ${v.version}:\n  ${problems.join('\n  ')}`);

    const schemaPath = `schema/openfloorplan-${v.version}.schema.json`;
    if (!blobs[schemaPath]) fail(`version ${v.version}: no ${schemaPath}`);
    let id;
    try {
      id = JSON.parse(blobs[schemaPath].toString('utf8')).$id;
    } catch (e) {
      fail(`version ${v.version}: schema is not valid JSON: ${e.message}`);
    }
    if (id !== schemaUrl(v.version))
      fail(`version ${v.version}: schema $id is ${id}, expected ${schemaUrl(v.version)}`);

    if (!blobs['spec/openfloorplan.md']) fail(`version ${v.version}: no spec/openfloorplan.md`);

    for (const [p, buf] of Object.entries(blobs)) {
      const served = servedPath(v.version, p);
      const dest = served ? join(rawDir, served) : join(specDir, `${v.version}.md`);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, buf);
    }
    console.log(`fetch-versions: ${v.version} at ${v.commit.slice(0, 7)}: tag ok, ${paths.length} files hashed and staged, $id ok`);
  }
} finally {
  src.close();
}
