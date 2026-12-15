# openfloorplan.net

The website for [Open Floor Plan](https://github.com/OpenScaleDrawing/OpenFloorPlan),
an open, vendor-neutral file format for floor plans.

The site serves each published version of the format (schema, examples,
conformance tests, and later the rendered spec) at stable addresses, built
from the tagged releases of the OpenFloorPlan repo. It never keeps its own
copy of them.

## Working on it

Needs [Bun](https://bun.sh).

```sh
bun install
bun run dev      # fetches published versions, then starts the dev server
bun run check    # the full build with every check, as Cloudflare runs it
```

## Licences

- Code: MIT ([LICENSE](LICENSE)).
- Site copy: CC BY 4.0 ([LICENSE-CONTENT](LICENSE-CONTENT)).
- The spec, schema, examples and conformance tests served here are
  © Lexi Creative Ltd under CC BY 4.0, from the OpenFloorPlan repo.
- Third-party code: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
