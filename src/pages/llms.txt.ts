// A short guide for language models: what Open Floor Plan is, and where the
// latest spec, schema and examples are. The implementers' page (Docs) joins
// it once it is published. (The AI tools page was dropped, 2026-12-19.)
import type { APIRoute } from 'astro';
import { builtPages } from '../data/pages.mjs';
import { latest } from '../data/published.mjs';
import { schemaUrl, site } from '../site.mjs';

export const GET: APIRoute = () => {
  const v = latest();
  const docs = builtPages().find((p) => p.slug === 'docs');
  const viewer = builtPages().find((p) => p.slug === 'viewer');
  const lines = [
    '# Open Floor Plan',
    '',
    '> An open, vendor-neutral file format for floor plans: walls, openings, rooms, levels and',
    '> the drawing around them, as JSON. Draft, work in progress.',
    '',
    `- [Specification, version ${v}](${site.origin}/spec/${v}/)`,
    `- [JSON Schema, version ${v}](${schemaUrl(v)})`,
    `- [Examples, version ${v}](${site.origin}/examples/${v}/)`,
    ...(docs ? [`- [For implementers](${site.origin}/docs/)`] : []),
    ...(viewer ? [`- [Check and view an OFP file in your browser](${site.origin}/viewer/)`] : []),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
