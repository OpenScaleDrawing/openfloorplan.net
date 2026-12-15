import { readFileSync } from 'node:fs';

/** Read and minimally validate a versions.json. Throws on anything unusable. */
export function readVersions(file) {
  let list;
  try {
    list = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`cannot read ${file}: ${e.message}`);
  }
  if (!Array.isArray(list) || !list.length) throw new Error(`${file} lists no versions`);
  for (const v of list) {
    if (!/^\d+\.\d+\.\d+$/.test(v?.version ?? '')) throw new Error(`bad version entry: ${JSON.stringify(v)}`);
    if (!/^[0-9a-f]{40}$/.test(v.commit ?? '')) throw new Error(`version ${v.version}: commit must be a full SHA`);
  }
  return list;
}

/** Where a published file is served from (and staged at), relative to the site root. */
export function servedPath(version, repoPath) {
  if (repoPath === `schema/openfloorplan-${version}.schema.json`)
    return `schema/${version}/openfloorplan.schema.json`;
  if (repoPath.startsWith('examples/')) return `examples/${version}/${repoPath.slice('examples/'.length)}`;
  if (repoPath.startsWith('conformance/'))
    return `conformance/${version}/${repoPath.slice('conformance/'.length)}`;
  return null; // the spec is rendered, not served raw
}
