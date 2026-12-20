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
  goatcounterScript: /** @type {null | { path: string, sha256: string, sourceUrl: string, upstreamSha256?: string }} */ (null),
  contactEmail: 'hello@openfloorplan.net',
};

/** The address a version's schema is served at, which is also its `$id`. */
export const schemaUrl = (version) =>
  `${site.origin}/schema/${version}/openfloorplan.schema.json`;
