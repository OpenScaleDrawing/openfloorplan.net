// Copied unchanged from simpledraw-site src/dev-annotations/integration.js (MIT; see THIRD-PARTY-NOTICES.md).
// Dev-only review comments: right-click text or an element on a page served by
// `astro dev`, type a comment, and it is saved to a JSON file that an agent can
// read. See "Dev annotations" in CLAUDE.md for the file format.
//
// Everything is registered only when `command === 'dev'`. A component rendered
// conditionally on `import.meta.env.DEV` is not enough: Astro still bundles its
// script into `dist/_astro/` once the script is too large to inline.

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROUTE = '/__annotations';
const MAX_BODY_BYTES = 64 * 1024;

/** @returns {import('astro').AstroIntegration} */
export default function devAnnotations() {
  return {
    name: 'dev-annotations',
    hooks: {
      'astro:config:setup': ({ command, config, injectScript, updateConfig, logger }) => {
        if (command !== 'dev') return;

        const file = process.env.ANNOTATIONS_FILE
          ? path.resolve(process.env.ANNOTATIONS_FILE)
          : path.join(fileURLToPath(config.root), '.annotations', 'annotations.json');
        logger.info(`comments are saved to ${file}`);

        const client = fileURLToPath(new URL('./client.js', import.meta.url)).replaceAll('\\', '/');
        injectScript('page', `import ${JSON.stringify(client)};`);
        updateConfig({ vite: { plugins: [storePlugin(file)] } });
      },
    },
  };
}

/** @param {string} file */
function storePlugin(file) {
  // Requests run one at a time, so two saves can never interleave their
  // read-modify-write of the file.
  let queue = Promise.resolve();

  return {
    name: 'dev-annotations-store',
    apply: /** @type {const} */ ('serve'),
    /** @param {import('vite').ViteDevServer} server */
    configureServer(server) {
      server.middlewares.use(ROUTE, (req, res) => {
        queue = queue.then(() => handle(req, res, file)).catch((err) => {
          send(res, err.status ?? 500, { error: err.message });
        });
      });
    },
  };
}

class HttpError extends Error {
  /** @param {number} status @param {string} message */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {string} file
 */
async function handle(req, res, file) {
  // Any page open in the same browser can send requests to localhost. A plain
  // form post cannot set a custom header, and the Origin check refuses requests
  // from every other origin.
  if (!req.headers['x-annotations']) throw new HttpError(403, 'missing X-Annotations header');
  const origin = req.headers.origin;
  if (origin && origin !== `http://${req.headers.host}`) {
    throw new HttpError(403, `origin ${origin} not allowed`);
  }

  // Connect strips the mount path, so req.url is "/", "/?page=…" or "/<id>".
  const url = new URL(req.url ?? '/', 'http://localhost');
  let id;
  try {
    id = decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new HttpError(400, 'malformed comment id');
  }

  if (req.method === 'GET' && !id) {
    const page = url.searchParams.get('page');
    const records = readRecords(file);
    return send(res, 200, page ? records.filter((r) => r.page === page) : records);
  }

  if (req.method === 'POST' && !id) {
    const body = await readBody(req);
    const records = readRecords(file);
    const record = newRecord(body);
    records.push(record);
    writeRecords(file, records);
    return send(res, 201, record);
  }

  if ((req.method === 'PATCH' || req.method === 'DELETE') && id) {
    const body = req.method === 'PATCH' ? await readBody(req) : {};
    const records = readRecords(file);
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) throw new HttpError(404, `no comment with id ${id}`);

    if (req.method === 'DELETE') {
      records.splice(index, 1);
      writeRecords(file, records);
      return send(res, 200, { deleted: id });
    }

    const record = records[index];
    if (body.comment !== undefined) record.comment = requireComment(body.comment);
    if (body.status !== undefined) {
      if (body.status !== 'open' && body.status !== 'resolved') {
        throw new HttpError(400, 'status must be "open" or "resolved"');
      }
      record.status = body.status;
    }
    record.updated = new Date().toISOString();
    writeRecords(file, records);
    return send(res, 200, record);
  }

  throw new HttpError(405, `${req.method} ${url.pathname} not supported`);
}

/** Builds a record from the client's fields, so the file never holds anything else. */
function newRecord(body) {
  if (body.kind !== 'text' && body.kind !== 'element') {
    throw new HttpError(400, 'kind must be "text" or "element"');
  }
  if (body.kind === 'text' && typeof body.quote?.exact !== 'string') {
    throw new HttpError(400, 'a text comment needs quote.exact');
  }
  if (typeof body.page !== 'string' || !body.page.startsWith('/')) {
    throw new HttpError(400, 'page must be a path');
  }
  const now = new Date().toISOString();
  return {
    id: randomUUID().slice(0, 8),
    created: now,
    updated: now,
    status: 'open',
    page: body.page,
    url: body.url,
    viewport: body.viewport,
    kind: body.kind,
    ...(body.kind === 'text' ? { quote: body.quote } : {}),
    selector: body.selector,
    element: body.element,
    heading: body.heading,
    comment: requireComment(body.comment),
  };
}

function requireComment(comment) {
  if (typeof comment !== 'string' || !comment.trim()) {
    throw new HttpError(400, 'comment must be non-empty text');
  }
  return comment;
}

/** @param {string} file */
function readRecords(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  let records;
  try {
    // Strip a byte-order mark: PowerShell's default UTF-8 writes one.
    records = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (err) {
    // Never write over a file we could not read: that would erase every comment
    // in it because of one bad hand-edit.
    throw new HttpError(500, `${file} is not valid JSON, so nothing was saved: ${err.message}`);
  }
  if (!Array.isArray(records)) {
    throw new HttpError(500, `${file} must hold a JSON array, so nothing was saved`);
  }
  return records;
}

/** @param {string} file @param {object[]} records */
function writeRecords(file, records) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(records, null, 2) + '\n');
  fs.renameSync(temp, file);
}

/** @param {import('node:http').IncomingMessage} req */
async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'request body too large');
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw new HttpError(400, 'request body is not valid JSON');
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'request body must be a JSON object');
  }
  return body;
}

/** @param {import('node:http').ServerResponse} res @param {number} status */
function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}
