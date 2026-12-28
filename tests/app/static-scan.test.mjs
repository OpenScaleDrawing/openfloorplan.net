// Static checks over the app's source. File text never goes into markup:
// no HTML-mode insertion anywhere in src/app/. The app never changes the
// address or the title. Visitor-facing words live in src/app/copy/ only, so
// no placeholder can hide elsewhere. Each scan has a planted-token control.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = join(import.meta.dir, '..', '..');
const appDir = join(root, 'src', 'app');

function sources (dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sources(p));
    else if (/\.(ts|mjs|js)$/.test(name)) out.push(p);
  }
  return out;
}

// Comments removed, so that a word in an explanation does not count; string
// literals kept.
const LITERAL = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g;
function code (text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '/') { while (i < text.length && text[i] !== '\n') i++; continue; }
    if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); i = e === -1 ? text.length : e + 2; continue; }
    if (c === '\'' || c === '"' || c === '`') {
      LITERAL.lastIndex = i;
      const m = LITERAL.exec(text);
      if (m && m.index === i) { out += m[0]; i += m[0].length; continue; }
    }
    out += c;
    i++;
  }
  return out;
}

const MARKUP = [/\binnerHTML\b/, /\bouterHTML\b/, /\binsertAdjacentHTML\b/, /parseFromString\s*\([^)]*['"]text\/html['"]/, /\bdocument\.write\b/];
const ADDRESS = [/\bpushState\b/, /\breplaceState\b/, /\blocation\s*\.\s*\w+\s*=(?!=)/, /\blocation\s*=(?!=)/, /\blocation\s*\.\s*(assign|replace|reload)\s*\(/, /document\s*\.\s*title\s*=(?!=)/];
const placeholderLiteral = (src) => (code(src).match(LITERAL) ?? []).some((l) => l.includes('[['));
const hits = (src, patterns) => patterns.filter((p) => p.test(code(src)));

const files = sources(appDir);
const rel = (p) => relative(appDir, p).split(sep).join('/');

describe('src/app scans', () => {
  test('the scan read the app (did-not-run guard)', () => {
    expect(files.length).toBeGreaterThanOrEqual(10);
    expect(files.map(rel)).toContain('detect.ts');
    expect(files.map(rel)).toContain('copy/common.ts');
  });

  test('no HTML-mode markup insertion', () => {
    const bad = files.filter((f) => hits(readFileSync(f, 'utf8'), MARKUP).length).map(rel);
    expect(bad).toEqual([]);
  });

  test('no change to the address or the title', () => {
    const bad = files.filter((f) => hits(readFileSync(f, 'utf8'), ADDRESS).length).map(rel);
    expect(bad).toEqual([]);
  });

  test('no string literal holding [[ outside src/app/copy/', () => {
    const bad = files.filter((f) => !rel(f).startsWith('copy/') && placeholderLiteral(readFileSync(f, 'utf8'))).map(rel);
    expect(bad).toEqual([]);
    // The scan read the copy modules, and every placeholder in them has been
    // replaced with approved words. (The planted literals below are the scan's
    // positive control.)
    expect(files.filter((f) => rel(f).startsWith('copy/')).length).toBe(4);
    expect(files.filter((f) => rel(f).startsWith('copy/') && placeholderLiteral(readFileSync(f, 'utf8'))).map(rel)).toEqual([]);
  });
});

describe('planted tokens are caught', () => {
  test.each([
    'el.innerHTML = x', 'el.outerHTML = x', "el.insertAdjacentHTML('beforeend', x)",
    "new DOMParser().parseFromString(s, 'text/html')", 'document.write(x)',
  ])('markup: %s', (src) => { expect(hits(src, MARKUP).length).toBeGreaterThan(0); });

  test.each([
    "history.pushState({}, '', '/x')", "history.replaceState(null, '')", "location.href = '/x'",
    "location = '/x'", "location.assign('/x')", "document.title = 'x'",
  ])('address: %s', (src) => { expect(hits(src, ADDRESS).length).toBeGreaterThan(0); });

  test('placeholders in literals, not in comments; SVG parsing and comparisons allowed', () => {
    expect(placeholderLiteral("const s = '[[x]]'")).toBe(true);
    expect(placeholderLiteral('const s = `a ${b} [[x]]`')).toBe(true);
    expect(placeholderLiteral('// words in [[x]]\nconst s = 1')).toBe(false);
    expect(hits("new DOMParser().parseFromString(s, 'image/svg+xml')", MARKUP)).toEqual([]);
    expect(hits('if (location.href === x) {}', ADDRESS)).toEqual([]);
    expect(hits("const u = 'https://example.com' // innerHTML", MARKUP)).toEqual([]);
  });
});
