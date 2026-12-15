// Is this build production or a preview?
//
// Preview only on a positive signal that it is not production: `astro dev`,
// or a Cloudflare build (WORKERS_CI=1) of a branch other than the production
// branch. Anything else is production, so a build run anywhere unexpected
// cannot publish an unapproved page. There is deliberately no override.
import { site } from '../site.mjs';

/* global __OFP_ASTRO_DEV__ */
const astroDev = typeof __OFP_ASTRO_DEV__ !== 'undefined' && __OFP_ASTRO_DEV__ === true;

/** @param {Record<string, string | undefined>} [env] */
export function buildMode(env = process.env) {
  if (astroDev) return 'preview';
  const branch = env.WORKERS_CI_BRANCH;
  if (env.WORKERS_CI === '1' && branch && branch !== site.productionBranch) return 'preview';
  return 'production';
}

export const isProduction = () => buildMode() === 'production';
