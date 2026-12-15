// Published versions, as pages see them: versions.json plus the files
// fetch-versions staged for each. Read with fs at render time (never
// import.meta.glob) so OFP_DATA_DIR is honoured.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readVersions } from '../../scripts/lib/versions.mjs';
import { rawDir, specDir, versionsFile } from './paths.mjs';

export const versions = () => readVersions(versionsFile);
export const latest = () => versions().at(-1).version;
export const isLatest = (v) => v === latest();

/** The staged spec Markdown for a version. */
export function specMarkdown(version) {
  const file = join(specDir, `${version}.md`);
  if (!existsSync(file)) throw new Error(`no staged spec for ${version} at ${file} (run fetch-versions)`);
  return readFileSync(file, 'utf8');
}

/**
 * Files staged for one version of a folder (`examples` or `conformance`):
 * names and sizes, and the README text if there is one.
 * @param {'examples' | 'conformance'} kind
 */
export function folder(kind, version) {
  const dir = join(rawDir, kind, version);
  if (!existsSync(dir)) throw new Error(`nothing staged for ${kind}/${version} (run fetch-versions)`);
  const files = readdirSync(dir)
    .filter((n) => statSync(join(dir, n)).isFile())
    .sort()
    .map((name) => ({ name, size: statSync(join(dir, name)).size }));
  const readme = files.find((f) => f.name === 'README.md');
  return { files, readme: readme ? readFileSync(join(dir, 'README.md'), 'utf8') : null };
}
