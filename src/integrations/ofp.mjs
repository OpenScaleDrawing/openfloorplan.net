// Site-specific build glue.
//
// 1. Tells the code whether this is `astro dev`, taken from Astro's own
//    command, never from the environment: Astro copies environment variables
//    and .env files into import.meta.env, so a stray DEV=true would otherwise
//    make a production build look like dev.
// 2. In dev only, serves the staged raw files (schema, examples, conformance)
//    at their published addresses. In builds they are copied into the output
//    after Astro runs (scripts/write-edge-files.mjs).
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { rawDir } from '../data/paths.mjs';

const TYPES = { '.json': 'application/json', '.md': 'text/markdown; charset=utf-8' };

/** @returns {import('astro').AstroIntegration} */
export default function ofp() {
  return {
    name: 'ofp',
    hooks: {
      'astro:config:setup': ({ command, updateConfig }) => {
        updateConfig({
          vite: {
            define: { __OFP_ASTRO_DEV__: JSON.stringify(command === 'dev') },
            plugins: command === 'dev' ? [serveRaw()] : [],
          },
        });
      },
    },
  };
}

function serveRaw() {
  return {
    name: 'ofp-serve-raw',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
        if (!/^\/(schema|examples|conformance)\//.test(path)) return next();
        const file = normalize(join(rawDir, path));
        if (!file.startsWith(rawDir + sep) || !existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
        res.setHeader('Access-Control-Allow-Origin', '*');
        createReadStream(file).pipe(res);
      });
    },
  };
}
