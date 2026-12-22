// The tool pages' production shape, on synthetic inputs: the counter rule,
// the CSP, the privacy parts and the placeholder rule.
import { describe, expect, test } from 'bun:test';
import { WORKER_CSP, checkToolPages, documentCsp, expectedToolChecks, inlineScriptHashes, toolHeaders, toolRedirects } from '../scripts/lib/verify-tools.mjs';

const INLINE = '<script>menu()</script>';
const page = (slug, extra = '') => `<html><body>${INLINE}<script type="module" src="/app/${slug}-page.js"></script>${extra}</body></html>`;
const converters = { slug: 'converters', tool: 'converter', published: true };
const viewer = { slug: 'viewer', tool: 'viewer', published: true };
const clean = { common: 'x', converter: 'x', viewer: 'x', static: 'x' };
const counter = { goatcounterScript: { path: '/vendor/goatcounter/count.v5.js', sha256: 'a' } };
const privacyOf = (parts) => `<p>${parts.map((p) => `<span data-privacy-part="${p}">files stay</span>`).join('')}</p>`;

function inputs (over = {}) {
  const pages = over.pages ?? [converters, viewer];
  const htmls = { 'converters/index.html': page('converter'), 'viewer/index.html': page('viewer'), ...(over.htmls ?? {}) };
  const tools = pages.filter((p) => p.tool);
  const hashes = inlineScriptHashes(tools.map((p) => htmls[`${p.slug}/index.html`]));
  return {
    mode: 'production',
    pages,
    html: (p) => htmls[p] ?? '',
    headers: over.headers ?? toolHeaders(tools, hashes),
    site: over.site ?? counter,
    copy: over.copy ?? clean,
    appFiles: over.appFiles === undefined ? (tools.length ? ['app/worker.js'] : null) : over.appFiles,
    manifestOutputs: ['app/worker.js'],
    privacy: over.privacy ?? privacyOf([...(pages.some((p) => p.slug === 'converters') ? ['converters'] : []), ...(pages.some((p) => p.slug === 'viewer') ? ['viewer'] : []), ...(tools.length ? ['common'] : [])]),
    ...over.extra,
  };
}
const run = (i) => {
  const r = checkToolPages(i);
  expect(r).toHaveLength(expectedToolChecks(i));
  return r.filter((x) => !x.ok).map((x) => x.label);
};

describe('checkToolPages, production', () => {
  test('published tool pages with the pinned counter copy pass', () => {
    expect(run(inputs())).toEqual([]);
  });

  test('a published tool page without the pinned counter copy fails', () => {
    expect(run(inputs({ site: {} })).join()).toContain('pinned counter copy');
  });

  test('a wrong CSP fails, and an over-long one fails', () => {
    const i = inputs();
    expect(run({ ...i, headers: i.headers.replace("'unsafe-eval'", '') }).length).toBeGreaterThan(0);
    const many = Array.from({ length: 40 }, (_, k) => `<script>s${k}()</script>`).join('');
    const long = inputs({ htmls: { 'converters/index.html': page('converter', many) } });
    expect(run(long).join()).toContain('at most 2000 characters');
  });

  test('a missing privacy part fails', () => {
    expect(run(inputs({ privacy: privacyOf(['converters', 'common']) })).join()).toContain('privacy part "viewer"');
  });

  test('the viewer published without the converter page, with no dead link, passes', () => {
    expect(run(inputs({ pages: [viewer], privacy: privacyOf(['viewer', 'common']) }))).toEqual([]);
  });

  test('a placeholder fails in a published tool page and in each copy module, and nowhere while nothing is published', () => {
    expect(run(inputs({ htmls: { 'converters/index.html': page('converter', '<p>[[x]]</p>') } })).join()).toContain('converters: no placeholder');
    for (const k of ['common', 'converter', 'viewer', 'static']) {
      expect(run(inputs({ copy: { ...clean, [k]: "'[[x]]'" } })).join()).toContain(`copy/${k}.ts`);
    }
    expect(run(inputs({ privacy: '<span data-privacy-part="converters">[[x]]</span><span data-privacy-part="viewer">y</span><span data-privacy-part="common">z</span>' })).join()).toContain('privacy parts');
    const unpublished = [{ ...converters, published: false }];
    // Not built in production at all: no page, no app, no placeholder rule.
    expect(run(inputs({ pages: [], copy: { common: '[[', converter: '[[', viewer: '[[', static: '[[' } }))).toEqual([]);
    expect(unpublished[0].published).toBe(false);
  });

  test('a converter-only placeholder does not block a viewer-only publish', () => {
    expect(run(inputs({ pages: [viewer], privacy: privacyOf(['viewer', 'common']), copy: { ...clean, converter: '[[x]]' } }))).toEqual([]);
  });

  test('a script from elsewhere fails; dist/app must equal the manifest', () => {
    expect(run(inputs({ htmls: { 'viewer/index.html': page('viewer', '<script src="https://gc.zgo.at/count.js"></script>') } })).join()).toContain('viewer: scripts only');
    expect(run(inputs({ appFiles: ['app/worker.js', 'app/extra.js'] })).join()).toContain('dist/app');
    expect(run(inputs({ pages: [], appFiles: ['app/worker.js'], privacy: '' })).join()).toContain('no dist/app');
  });
});

// The plan's two policies, copied as literals: a change to either is a
// visible edit in two places, and a loosened policy fails here.
const PLAN_DOCUMENT_CSP = "default-src 'none'; script-src 'self' 'unsafe-eval' 'sha256-x'; worker-src 'self'; child-src 'self'; connect-src 'self' https://openfloorplan.goatcounter.com; img-src 'self' data: https://openfloorplan.goatcounter.com; style-src 'self' 'unsafe-inline'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'";
const PLAN_WORKER_CSP = "default-src 'none'; script-src 'self' 'unsafe-eval'; connect-src 'self'; img-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'";

test('the policies are exactly the plan\'s', () => {
  expect(documentCsp(['sha256-x'])).toBe(PLAN_DOCUMENT_CSP);
  expect(WORKER_CSP).toBe(PLAN_WORKER_CSP);
});

test('the edge rules', () => {
  const h = toolHeaders([converters], ['sha256-abc']);
  expect(h).toContain(`/converters/*\n  Content-Security-Policy: ${documentCsp(['sha256-abc'])}`);
  expect(h).toContain(`/app/*\n  Content-Security-Policy: ${WORKER_CSP}`);
  expect(h).not.toContain('/viewer/*');
  expect(toolHeaders([], [])).toBe('');
  expect(WORKER_CSP).not.toContain('goatcounter');
  expect(toolRedirects(true)).toEqual(['/validator /viewer/ 301', '/validator/ /viewer/ 301']);
  expect(toolRedirects(false)).toEqual([]);
  expect(inlineScriptHashes(['<script>a</script><script src="/x.js"></script>', '<script>a</script>'])).toHaveLength(1);
});
