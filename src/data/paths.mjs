// Where the site's data lives. Every script, the Astro config and every page
// that reads published versions resolves its paths here, so a test can build
// the site from other data into another output directory by setting two
// environment variables.
//
// Defaults come from the working directory (the repo root when run normally),
// never from import.meta.url: in prerendered pages that points into Astro's
// build output, not into src/.
import { resolve } from 'node:path';

/** Where inputs live: versions.json and the generated/ tree. */
export const dataDir = resolve(process.env.OFP_DATA_DIR || process.cwd());

/** Astro's build output directory. */
export const outDir = resolve(process.env.OFP_OUT_DIR || resolve(process.cwd(), 'dist'));

export const versionsFile = resolve(dataDir, 'versions.json');
export const generatedDir = resolve(dataDir, 'generated');
/** Raw files staged at their published addresses (schema/, examples/, conformance/). */
export const rawDir = resolve(generatedDir, 'raw');
/** Spec Markdown, one file per version. */
export const specDir = resolve(generatedDir, 'spec');

/**
 * Converter staging and the in-browser app's bundles. Kept apart from the
 * data directory: the fixture builds from synthetic data but reads the real
 * staging, and nothing here is published data.
 */
export const toolsDir = resolve(process.env.OFP_TOOLS_DIR || resolve(process.cwd(), '.tools'));
