// A short guide for language models: what Open Floor Plan is, and where the
// latest spec, schema and examples are. The AI tools page joins it once it is
// published.
import type { APIRoute } from 'astro';
import { builtPages } from '../data/pages.mjs';
import { latest } from '../data/published.mjs';
import { schemaUrl, site } from '../site.mjs';

export const GET: APIRoute = () => {
  const v = latest();
  const ai = builtPages().find((p) => p.slug === 'ai');
  const lines = [
    '# Open Floor Plan',
    '',
    '> An open, vendor-neutral file format for floor plans: walls, openings, rooms, levels and',
    '> the drawing around them, as JSON. Draft, work in progress.',
    '',
    `- [Specification, version ${v}](${site.origin}/spec/${v}/)`,
    `- [JSON Schema, version ${v}](${schemaUrl(v)})`,
    `- [Examples, version ${v}](${site.origin}/examples/${v}/)`,
    ...(ai ? [`- [For AI tools](${site.origin}/ai/)`] : []),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
