// One place for the site's settings. Each is flipped here and nowhere else.

export const site = {
  origin: 'https://openfloorplan.net',
  /** The branch Cloudflare deploys to production. Every other branch is a Preview. */
  productionBranch: 'deploy',
  specRepoUrl: 'https://github.com/OpenScaleDrawing/OpenFloorPlan',
  specRepoGitUrl: 'https://github.com/OpenScaleDrawing/OpenFloorPlan.git',
  /** True once OpenFloorPlan is public. */
  repoPublic: true,
  /** True once GitHub Discussions are switched on for OpenFloorPlan. */
  discussionsOn: false,
  /** GoatCounter site code (openfloorplan.goatcounter.com). Counted in production builds only. */
  goatcounterCode: 'openfloorplan',
  /**
   * The pinned copy of GoatCounter's count.js, once committed under
   * public/vendor/goatcounter/: { path, sha256, sourceUrl, upstreamSha256? }.
   * Until then production pages load GoatCounter's own tag. A tool page cannot
   * be published without it.
   */
  goatcounterScript: /** @type {null | { path: string, sha256: string, sourceUrl: string, upstreamSha256?: string }} */ ({
    path: '/vendor/goatcounter/count.792b7abd.js',
    sha256: '792b7abd26c1fb6ae62906833e09a301251e2641816e69e4f95aba518f3fe3f0',
    // Fetched 2026-12-26; byte-identical to public/count.js on GoatCounter's master.
    sourceUrl: 'https://gc.zgo.at/count.js',
  }),
  contactEmail: 'hello@openfloorplan.net',
};

/** The address a version's schema is served at, which is also its `$id`. */
export const schemaUrl = (version) =>
  `${site.origin}/schema/${version}/openfloorplan.schema.json`;
