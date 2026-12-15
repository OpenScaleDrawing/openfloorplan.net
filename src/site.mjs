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
  contactEmail: 'hello@openfloorplan.net',
};

/** The address a version's schema is served at, which is also its `$id`. */
export const schemaUrl = (version) =>
  `${site.origin}/schema/${version}/openfloorplan.schema.json`;
