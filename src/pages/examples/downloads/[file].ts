// The Examples page's downloads, written into the build as static files: only
// when the page itself is built.
import type { APIRoute, GetStaticPaths } from 'astro';
import { downloadPaths } from '../../../data/demo-examples.mjs';
import { builtPages } from '../../../data/pages.mjs';

export const getStaticPaths: GetStaticPaths = () => downloadPaths(builtPages().some((p) => p.slug === 'examples'));

export const GET: APIRoute = ({ props }) => new Response(props.bytes, { headers: { 'Content-Type': props.mime } });
