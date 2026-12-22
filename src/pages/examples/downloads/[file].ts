// The Examples page's downloads, written into the build as static files: only
// when the page itself is built.
import type { APIRoute, GetStaticPaths } from 'astro';
import { DEMO_ZIP, demoPlans, demoZip } from '../../../data/demo-examples.mjs';
import { builtPages } from '../../../data/pages.mjs';

export const getStaticPaths: GetStaticPaths = async () => {
  if (!builtPages().some((p) => p.slug === 'examples')) return [];
  const plans = await demoPlans();
  return [
    ...plans.flatMap((p) => p.downloads.map((d) => ({ params: { file: d.fileName }, props: { bytes: d.bytes, mime: d.mime } }))),
    { params: { file: DEMO_ZIP }, props: { bytes: await demoZip(), mime: 'application/zip' } },
  ];
};

export const GET: APIRoute = ({ props }) =>
  new Response(props.bytes, { headers: { 'Content-Type': props.mime } });
