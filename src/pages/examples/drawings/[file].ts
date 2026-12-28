// Each Examples-page drawing as a file of its own, so it can be opened full
// size in a tab: only when the page itself is built.
import type { APIRoute, GetStaticPaths } from 'astro';
import { demoPlans } from '../../../data/demo-examples.mjs';
import { builtPages } from '../../../data/pages.mjs';

export const getStaticPaths: GetStaticPaths = async () => {
  if (!builtPages().some((p) => p.slug === 'examples')) return [];
  return (await demoPlans()).map((p) => ({ params: { file: `${p.id}.svg` }, props: { svg: p.svg } }));
};

export const GET: APIRoute = ({ props }) => new Response(props.svg, { headers: { 'Content-Type': 'image/svg+xml' } });
