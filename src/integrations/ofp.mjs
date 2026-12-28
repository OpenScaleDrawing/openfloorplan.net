// Site-specific build glue.
//
// 1. Tells the code whether this is `astro dev`, taken from Astro's own
//    command, never from the environment: Astro copies environment variables
//    and .env files into import.meta.env, so a stray DEV=true would otherwise
//    make a production build look like dev.
// 2. In dev only, serves the staged raw files (schema, examples, conformance)
//    at their published addresses, and the built app at /app/. In builds they
//    are copied into the output after Astro runs (scripts/write-edge-files.mjs).
//    The app is built by predev; an edit to src/app/ needs a dev restart.
//    It also passes the Examples page's file routes on with the trailing slash
//    the dev server wants.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { rawDir, toolsDir } from '../data/paths.mjs';

// .js: module scripts and module workers are refused under any other type.
const TYPES = { '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.js': 'text/javascript' };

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
        // The Examples page's files are built routes; the site's trailing-slash
        // rule would 404 them in dev, though a build writes them as named.
        if (/^\/examples\/(downloads|drawings)\/[^/]+\.[\w]+$/.test(path)) {
          req.url = `${path}/`;
          return next();
        }
        const app = path.startsWith('/app/');
        if (!app && !/^\/(schema|examples|conformance)\//.test(path)) return next();
        const root = app ? join(toolsDir, 'app') : rawDir;
        const file = normalize(join(root, path));
        if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
        if (!app) res.setHeader('Access-Control-Allow-Origin', '*');
        createReadStream(file).pipe(res);
      });
    },
  };
}
