// GitHub's heading anchors, so that a link to a converter's loss description
// lands on its heading: lower-case; drop punctuation other than `-` and `_`;
// each space becomes `-`; a repeated slug gets `-1`, `-2` and so on.

const DROP = /[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu

export const githubSlug = (heading: string): string =>
  heading.trim().toLowerCase().replace(DROP, '').replace(/ /g, '-')

/** The slugs of a document's headings, in order, de-duplicated as GitHub does. */
export function githubSlugs (headings: readonly string[]): string[] {
  const seen = new Map<string, number>()
  return headings.map(h => {
    const base = githubSlug(h)
    let slug = base
    if (seen.has(base)) {
      do {
        const n = seen.get(base)! + 1
        seen.set(base, n)
        slug = `${base}-${n}`
      } while (seen.has(slug))
    }
    seen.set(slug, 0)
    return slug
  })
}

/** The ATX headings of a Markdown document, outside fenced code. */
export function markdownHeadings (markdown: string): string[] {
  const out: string[] = []
  let fence: string | undefined
  for (const line of markdown.split(/\r?\n/)) {
    const f = /^ {0,3}(```|~~~)/.exec(line)
    if (f) { fence = fence === undefined ? f[1] : (fence === f[1] ? undefined : fence); continue }
    if (fence !== undefined) continue
    const m = /^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(line)
    if (m) out.push(m[1])
  }
  return out
}
