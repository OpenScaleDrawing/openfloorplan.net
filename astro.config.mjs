// @ts-check
import { defineConfig } from 'astro/config';
import devAnnotations from './src/dev-annotations/integration.js';
import ofp from './src/integrations/ofp.mjs';
import { outDir } from './src/data/paths.mjs';
import { site } from './src/site.mjs';

export default defineConfig({
  site: site.origin,
  outDir,
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [ofp(), devAnnotations()],
});
