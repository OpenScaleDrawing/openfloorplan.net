import { expect, test } from 'bun:test';
import { renderMarkdown, siblingLinks, specLinks } from '../src/lib/markdown.mjs';

const spec = (md) => renderMarkdown(md, { where: 'test', rewrite: specLinks('0.0.1') });

test('the three known spec links are rewritten to the same version', async () => {
  const { html } = await spec(
    '[s](../schema/openfloorplan-0.0.1.schema.json) [e](../examples/) [c](../conformance/)',
  );
  expect(html).toContain('href="/schema/0.0.1/openfloorplan.schema.json"');
  expect(html).toContain('href="/examples/0.0.1/"');
  expect(html).toContain('href="/conformance/0.0.1/"');
});

test('another relative link fails, naming it', async () => {
  await expect(spec('[x](../scripts/validate.mjs)')).rejects.toThrow('../scripts/validate.mjs');
});

test("a schema link for a different version is not rewritten, so it fails", async () => {
  await expect(spec('[x](../schema/openfloorplan-0.0.2.schema.json)')).rejects.toThrow('0.0.2');
});

test('absolute URLs and matching anchors pass through untouched', async () => {
  const { html, title } = await spec('# OpenFloorPlan 0.0.1\n\n## 15.3 Operation and leaves\n\n[a](#153-operation-and-leaves) [b](https://semver.org/) [m](mailto:x@example.com)');
  expect(title).toBe('OpenFloorPlan 0.0.1');
  expect(html).toContain('id="153-operation-and-leaves"');
  expect(html).toContain('href="#153-operation-and-leaves"');
  expect(html).toContain('href="https://semver.org/"');
});

test('an in-page link with no matching heading fails, naming it', async () => {
  await expect(spec('## One\n\n[x](#two)')).rejects.toThrow('#two');
});

test('README links to published sibling files become raw addresses; others fail', async () => {
  const rewrite = siblingLinks('/conformance/0.0.1/', ['case.json']);
  const { html } = await renderMarkdown('[a](case.json) [b](./case.json)', { where: 't', rewrite });
  expect(html.match(/href="\/conformance\/0\.0\.1\/case\.json"/g)?.length).toBe(2);
  await expect(renderMarkdown('[a](missing.json)', { where: 't', rewrite })).rejects.toThrow('missing.json');
});

test('a relative image fails, naming it', async () => {
  await expect(spec('![plan](diagram.png)')).rejects.toThrow('diagram.png');
});

test('raw HTML fails rather than being dropped', async () => {
  await expect(spec('Line<br>break')).rejects.toThrow('raw HTML');
});
