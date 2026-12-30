// GitHub's heading slugs, and the loss-description links built with them. The
// staged READMEs' headings are checked against these by fetch-converters.
import { expect, test } from 'bun:test';
import { lossesUrl } from '../../src/app/report/losses.ts';
import { githubSlug, githubSlugs, markdownHeadings } from '../../src/app/report/slug.ts';

test('lower-case, punctuation other than - and _ dropped, spaces to -', () => {
  expect(githubSlug('What is lost each way')).toBe('what-is-lost-each-way');
  expect(githubSlug('OFP → Sweet Home 3D')).toBe('ofp--sweet-home-3d');
  expect(githubSlug('Sweet Home 3D → OFP')).toBe('sweet-home-3d--ofp');
  expect(githubSlug('Gridsnap → OFP')).toBe('gridsnap--ofp');
  expect(githubSlug("Kept in the file, but other tools won't show")).toBe('kept-in-the-file-but-other-tools-wont-show');
  expect(githubSlug('snake_case and-dash: (yes)')).toBe('snake_case-and-dash-yes');
  expect(githubSlug('Ünïcode héadings')).toBe('ünïcode-héadings');
});

test('repeated headings get -1, -2', () => {
  expect(githubSlugs(['Notes', 'Notes', 'Notes', 'Notes-1'])).toEqual(['notes', 'notes-1', 'notes-2', 'notes-1-1']);
});

test('Markdown headings outside fenced code', () => {
  const md = '# Title\n\n## What is lost ##\n```\n# not a heading\n```\n### OFP → Sweet Home 3D\n';
  expect(markdownHeadings(md)).toEqual(['Title', 'What is lost', 'OFP → Sweet Home 3D']);
});

test('loss links: pinned commit, the right file and heading per direction, none for a complete step', () => {
  const sha = 'a'.repeat(40);
  expect(lossesUrl('opencalque', 'ofp', sha)).toBe(`https://github.com/OpenScaleDrawing/ofp-labs/blob/${sha}/opencalque/README.md#what-is-lost-each-way`);
  expect(lossesUrl('ofp', 'opencalque', sha)).toBeUndefined();
  expect(lossesUrl('ofp', 'sweethome3d', sha)).toBe(`https://github.com/OpenScaleDrawing/ofp-labs/blob/${sha}/sweethome3d/README.md#ofp--sweet-home-3d`);
  expect(lossesUrl('sweethome3d', 'ofp', sha)).toMatch(/#sweet-home-3d--ofp$/);
  expect(lossesUrl('simpledraw', 'ofp', sha)).toBeUndefined();
  expect(() => lossesUrl('opencalque', 'ofp', 'abc')).toThrow();
});
