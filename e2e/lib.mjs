// What the browser tests share: the page instrumentation, the request log,
// and choosing a file.
import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const repoRoot = resolve(import.meta.dirname, '..');
export const toolsDir = process.env.OFP_TOOLS_DIR || join(repoRoot, '.tools');
export const testInput = (...p) => readFileSync(join(toolsDir, 'converters-test', ...p));
export const pins = () => Object.fromEntries(JSON.parse(readFileSync(join(toolsDir, 'pins.json'), 'utf8')).map((p) => [p.component, p]));

/**
 * Before any page script: a log of CSP violations; a rAF heartbeat recording
 * the longest gap between frames since the last reset; a counter stub (unless
 * `counter: false`); and the Worker spy. The spy always forwards to the real
 * Worker, so the floor probe behaves as without it; it counts, inside a try,
 * only workers whose URL is under /app/.
 */
export async function instrument (page, { counter = true } = {}) {
  await page.addInitScript(({ counter }) => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push({ blockedURI: e.blockedURI, directive: e.violatedDirective }));
    window.__maxGap = 0;
    let last = performance.now();
    window.__resetGap = () => { window.__maxGap = 0; last = performance.now(); };
    const tick = (t) => { window.__maxGap = Math.max(window.__maxGap, t - last); last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    if (counter) {
      window.__events = [];
      window.goatcounter = { count: (e) => window.__events.push(e) };
    }
    window.__workers = 0;
    const Real = window.Worker;
    function Spy (url, options) {
      try {
        const u = new URL(String(url), location.href);
        if (u.origin === location.origin && u.pathname.startsWith('/app/')) window.__workers++;
      } catch {}
      return new Real(url, options);
    }
    Spy.prototype = Real.prototype;
    window.Worker = Spy;
  }, { counter });
}

/** Every request the page and its workers make. */
export function requestLog (page) {
  const log = [];
  page.on('request', (r) => log.push({ method: r.method(), url: r.url(), body: r.postData() }));
  return log;
}

/** Opens a tool page and waits until it is ready for a file. */
export async function open (page, path, opts) {
  await instrument(page, opts);
  await page.goto(path);
  await expect(page.locator('[data-ref="drop"]')).toBeVisible();
  await expect(page.locator('[data-ref="unsupported"]')).toBeHidden();
}

export const chooseFile = (page, name, buffer, mimeType = 'application/octet-stream') =>
  page.setInputFiles('[data-ref="file"]', { name, mimeType, buffer: Buffer.from(buffer) });

export const live = (page) => page.locator('[data-ref="live"]');

const tool = (page) => page.locator('[data-tool]');

/** Converts the chosen file to a target on the converter page and waits for an end state. */
export async function convert (page, to, { timeout = 60_000 } = {}) {
  const state = async () => `state ${await tool(page).getAttribute('data-state')}: ${await page.locator('[data-ref="live"]').textContent()}`;
  await expect(page.locator('[data-ref="to"]'), { message: 'the file was read' }).toBeEnabled({ timeout }).catch(async (e) => { throw new Error(`${e.message}\n${await state()}`); });
  await page.selectOption('[data-ref="to"]', to);
  await page.click('[data-ref="convert"]');
  await expect(tool(page)).toHaveAttribute('data-state', /^(done|refused|failed|too-slow)$/, { timeout });
}

/** Waits for the converter's drawing to settle: drawn, or replaced by a note saying why not. */
export async function drawingSettled (page, timeout = 60_000) {
  await expect(tool(page)).toHaveAttribute('data-drawing', /^(shown|bug|too-large|too-complex)$/, { timeout });
}

/** Waits for the viewer to reach an end state. */
export async function viewSettled (page, timeout = 60_000) {
  await expect(tool(page)).toHaveAttribute('data-state', /^(shown-valid|shown-invalid|too-large-to-show|verdict-only|invalid-no-drawing|other-format|refused|too-slow|render-failed)$/, { timeout });
}

export const SENTINEL = 'ZZSENTINELZZ';
