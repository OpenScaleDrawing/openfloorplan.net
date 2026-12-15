// Markdown from the format repo, rendered for the site.
//
// Relative links (and images) in the source point at files in the format repo. Each one
// must be rewritten to the address the site serves it at; a relative link
// nothing rewrites fails the build, so a new link in a later version cannot
// silently 404. In-page links (#x) must each match a heading id on the page,
// which also proves the slugs match GitHub's (rehype-slug uses the same
// algorithm).
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { toString } from 'hast-util-to-string';
import { visit } from 'unist-util-visit';

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Rewrites relative links with `rewrite(href)`, which returns the site
 * address or null. Anything relative that comes back null is collected in
 * `unresolved`.
 * @param {{ rewrite: (href: string) => string | null, unresolved: string[] }} opts
 */
export function rehypeOfpLinks({ rewrite, unresolved }) {
  return (tree) => {
    visit(tree, 'element', (node) => {
      const attr = node.tagName === 'a' ? 'href' : node.tagName === 'img' ? 'src' : null;
      if (!attr) return;
      const href = node.properties?.[attr];
      if (typeof href !== 'string' || href.startsWith('#') || SCHEME.test(href) || href.startsWith('//')) return;
      const to = rewrite(href);
      if (to) node.properties[attr] = to;
      else unresolved.push(href);
    });
  };
}

/**
 * Render Markdown to HTML. Throws, naming `where`, on an unresolved relative
 * link or an in-page link with no matching id.
 * @param {string} md
 * @param {{ where: string, rewrite: (href: string) => string | null }} opts
 * @returns {Promise<{ html: string, title: string | null }>}
 */
export async function renderMarkdown(md, { where, rewrite }) {
  const unresolved = [];
  const rawHtml = [];
  const ids = new Set();
  const anchors = [];
  let title = null;

  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    // Raw HTML would be dropped silently by remark-rehype; fail instead.
    .use(() => (tree) => visit(tree, 'html', (node) => { rawHtml.push(node.value.trim().slice(0, 40)); }))
    .use(remarkRehype)
    .use(rehypeSlug)
    .use(rehypeOfpLinks, { rewrite, unresolved })
    .use(() => (tree) => {
      visit(tree, 'element', (node) => {
        const p = node.properties ?? {};
        if (p.id) ids.add(String(p.id));
        if (node.tagName === 'h1' && title === null) title = toString(node).trim();
        if (node.tagName === 'a' && typeof p.href === 'string' && p.href.startsWith('#'))
          anchors.push(decodeURIComponent(p.href.slice(1)));
      });
    })
    .use(rehypeStringify)
    .process(md);

  const problems = [
    ...unresolved.map((h) => `relative link "${h}" has no site address`),
    ...rawHtml.map((h) => `raw HTML "${h}" is not rendered`),
    ...anchors.filter((a) => a && !ids.has(a)).map((a) => `in-page link "#${a}" matches no id`),
  ];
  if (problems.length) throw new Error(`${where}:\n  ${problems.join('\n  ')}`);
  return { html: String(file), title };
}

/** The three places the spec links to, rewritten to the same version's addresses. */
export function specLinks(version) {
  const map = {
    [`../schema/openfloorplan-${version}.schema.json`]: `/schema/${version}/openfloorplan.schema.json`,
    '../examples/': `/examples/${version}/`,
    '../conformance/': `/conformance/${version}/`,
  };
  return (href) => map[href] ?? null;
}

/**
 * Links in a folder's README to its own files: `x.json` or `./x.json`
 * becomes the file's raw address, if the file is published.
 */
export function siblingLinks(base, names) {
  return (href) => {
    const name = href.replace(/^\.\//, '');
    return names.includes(name) ? `${base}${name}` : null;
  };
}
