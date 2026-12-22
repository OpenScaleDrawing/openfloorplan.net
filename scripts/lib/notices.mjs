// Whether THIRD-PARTY-NOTICES.md covers everything the site ships: each npm
// package the app bundles, each pinned component, and each piece of embedded
// third-party data (src/data/embedded-notices.mjs).

export const COMPONENT_HEADINGS = {
  spec: ["### OpenFloorPlan's checks", "### OpenFloorPlan's schema"],
  renderer: ['### ofp-converters'],
  simpledraw: ['### ofp-converters'],
  labs: ['### ofp-labs'],
};

/** The headings the notices lack, for these inputs. */
export function missingNotices(text, { npm, components, embedded, site }) {
  const want = [
    ...npm.map((p) => `### \`${p}\``),
    ...components.flatMap((c) => COMPONENT_HEADINGS[c] ?? [`(no heading known for component ${c})`]),
    ...embedded.filter((e) => !e.when || site[e.when]).map((e) => e.heading),
  ];
  const lines = text.split(/\r?\n/);
  return [...new Set(want)].filter((h) => !lines.some((l) => l.startsWith(h)));
}
