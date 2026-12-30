# Design notes

Why the site is built the way it is, where the code alone does not say.

## Converter pins

The converter and viewer pages run converters, the renderer and OFP's own
checks in the visitor's browser. `converters.json` pins each of four
components to one commit: `spec` (OpenFloorPlan's checks and schema),
`renderer` (ofp-converters' SVG renderer, plan-symbols and plan-geometry),
`simpledraw` (ofp-converters' SimpleDraw converter) and `labs` (ofp-labs'
Gridsnap, OpenCalque and Sweet Home 3D converters). A component is pinned rather than a
repo, because the renderer and the SimpleDraw converter move at different
times.

- **Staging.** `scripts/fetch-converters.mjs` reads the pinned files with
  `git cat-file` into `toolsDir` (`OFP_TOOLS_DIR`, default `.tools/`), never
  through a checkout. `scripts/build-app.mjs` builds `src/app/` against that
  staging, resolving each `ofp:` specifier to its component.
- **Fetch by SHA only.** Without a local store, each pin is fetched with
  `git fetch --depth 1 <url> <sha>`, plus a commits-only clone that answers
  whether the pin is on `main`. If GitHub will not serve a SHA, the build fails
  and says so; there is no fallback to a branch tip.
- **The cache** lives in `<toolsDir>/.git-cache/<component>/` and is emptied
  before every use, so every build and every `bun run dev` fetches again.
- **Unmerged pins.** A pin that is not on its repo's `main` fails a production
  build and a build of `main`. Anywhere else it is a warning, `pins.json`
  records `onMain: false`, and the pages show a preview-only banner.
  `predev` passes `--allow-unmerged-pins`, because a plain `bun` script runs in
  production mode; `check` never does.
- **Moving a pin.** `bun run converters:record <component> <sha>` runs
  `fetch-converters` against a temporary copy of `converters.json` and writes
  the file only if that run passed. Pass `--allow-unmerged-pins` to record a
  branch under review. Run `bun run e2e` on every pin-move PR and paste its
  output into the PR.
- **Offline dev** needs all three local stores: `OFP_REPO_DIR`,
  `OFP_CONVERTERS_REPO_DIR` and `OFP_LABS_REPO_DIR`. A local store's
  `origin/main` is not authoritative: it can lag GitHub.
- **One copy of OFP's checks.** The renderer and the SimpleDraw converter each
  pin an OpenFloorPlan commit in their `package.json`; `fetch-converters` fails
  unless both equal the `spec` component's. ajv is the site's own, pinned to
  the versions OpenFloorPlan's lock names, and the build fails unless exactly
  one copy of the checks, the schema and ajv's core is bundled.
- **Freshness.** `build-app` records the hash of every input in its manifest.
  The engine's tests recompute it and fail on a stale build.
- Edits to `src/app/` need a dev-server restart: `predev` builds the app.

## CSP and eval

The tool pages and the app's files each get a Content Security Policy, written
by `scripts/write-edge-files.mjs` and checked whole by `verify-dist`.

- **`'unsafe-eval'`.** OFP's checks compile the schema with ajv at run time,
  as the checks themselves do; a precompiled validator would be site-side code
  that no OFP test runs. ajv runs only in the worker. The document's policy
  allows eval too, for engines in which a dedicated worker takes the
  document's policy rather than its own response's.
- **File text never becomes markup.** Report lines, messages, names and ids
  are inserted as text. The one parse is the drawing, as SVG. A test bans
  HTML-mode insertion in `src/app/`.
- **The worker's `connect-src 'self'`** is there so the browser tests can prove
  their request log sees the worker's requests (a canary fetch). If a browser
  test shows that a blocked worker request is reported anyway, it can become
  `'none'`.
- **The worker's policy has no counter host.** The worker never loads the
  counter.
- **A CSP does not govern navigation.** The app never changes the address or
  the title; a test checks the source for it.
- **Header length.** `verify-dist` fails on a `_headers` CSP line over 2,000
  characters, Cloudflare's stated cap, which this site has not verified.

## Tool pages and the publishing switch

- The converter page is `/converters/`; the viewer is `/viewer/`, with no menu
  entry. `/validator` redirects to it (301) once it is built.
- Both render through the `[page]` route. Their only scripts are the app's
  page scripts, from `/app/`.
- **Publishing order.** The app lands with both pages unpublished. Their words
  are placeholders in `[[…]]`, in the tool components' slots, the privacy
  page's parts and `src/app/copy/`. A production build fails on a `[[` left in
  a published tool page, in a privacy part, or in the copy module of a
  published page; it never scans the whole site, because the spec has `[[` in
  its JSON examples. Publishing a tool page also needs the pinned counter copy
  (`site.goatcounterScript`): the counter beside a visitor's file must be the
  checked one.
- **The privacy page's paragraph** is in parts, each with a
  `data-privacy-part` attribute and shown only when its page is built, so
  publishing one page first makes no claim about the other.
- **Counter events** are whole objects from fixed lists, one per conversion
  and at most one per viewed file; Cancel sends none. A missing or throwing
  counter never stops the page.

## Counting what a conversion loses

- A step counts its lost and changed entries; notes, and data kept for one app
  only, are shown and never counted. The total is the sum of the steps, and is
  "at least" when a step cannot list everything it loses.
- **Other apps' data** in an OFP file is counted by the page from the file
  itself, once per element (the file's own extensions count as one), so every
  target counts it the same way.
- **The source app's own data in a two-step conversion** (A → OFP → B) is
  computed on the intermediate OFP exactly as a one-step conversion from that
  OFP computes it, and counted in step 1, in one "data only A can use" group.
- **One step and two can differ by the elements step 2 drops whole.** A
  one-step OFP → B does not also count A's data on an element B's converter
  already lists as lost; in two steps, step 1 counts A's data on it and step 2
  counts the element. Spec decision 6 allows an element to be counted in each
  step, so this is accepted rather than reconciled.
- For SimpleDraw's import, only its keys for an element that is not written
  mean the element is gone; its other "lost" lines are about part of an
  element that is still written.

## The checks' own words

The viewer's problem list mixes two sources. Schema problems are the page's
words (`src/app/copy/common.ts`, `checks`), placeholders like the rest of the
copy. Reference and ring problems and warnings are OFP's checks' own text
(`checks-core.mjs` at the pinned commit), shown as they are: the page's copy
does not own them, and changing them is a change to OFP's checks.

## Browser floor

Both pages need module workers; the converter also needs
`DecompressionStream('deflate-raw')`, but only to read a zipped `.sh3d`. The
module-worker probe calls the `Worker` constructor with a URL no engine can
parse and an options object whose `type` is a getter: an engine that knows
`type` reads it before the URL fails, so the probe needs no CSP allowance and
fetches nothing. A browser limitation is not a converter defect, so its
message offers no report link. The probe's behaviour is verified in Chromium
only.

## The Examples page

`/examples/` shows a few of OFP's example plans, each drawn, shown in the
floor plan editors that open it, and offered in every format with that
conversion's report. It is an ordinary `pages.mjs` page, so the publishing
switch holds it back until its words are approved. It is not a `tool` page: it
runs no script and needs no CSP.

- **Its plans are pinned apart from the converters.** `demo-examples.json`
  names one OpenFloorPlan commit and the SHA-256 of each file;
  `fetch-demo-examples` stages them under `<toolsDir>/demo-examples/`, with the
  same on-main rule as a converter pin. Moving the `spec` component's pin to
  pick up new examples would also mean moving the converters' own pin of the
  spec (`checkSpecPins`), which is a release of `ofp-converters`. The plans are
  inputs, not code, so they move on their own. To change them, edit the commit
  and hashes (`git cat-file blob <sha>:examples/<file> | sha256sum`).
- **Converted at build time by the engine the tests use**
  (`<toolsDir>/app-test/pipeline.mjs`, checked fresh), under the OFP file's
  download name, so each download is byte for byte what the Converters page
  makes from that file. Any failure, refusal or capped report fails the build.
- **Downloads are static files** at `/examples/downloads/<name>`, written by
  an Astro endpoint only when the page is built. `verify-dist` checks each link
  has its file. Each drawing is also its own file, `/examples/drawings/<plan>.svg`,
  so it opens full size in a tab.
- **Dev serves these with a rewrite.** The site's `trailingSlash: 'always'`
  makes the dev server 404 a dynamic route's address without a slash (a static
  one like `llms.txt.ts` is exempt), though a build writes the files as named.
  `src/integrations/ofp.mjs` adds the slash in dev for `/examples/downloads/`
  and `/examples/drawings/` only.
- **The report reuses the Converters page's words** (`src/app/copy/`) and its
  outline (`stepOutline`), at group level: a group's heading, or its entries
  where it has none, with identical lines counted once. In production the page
  must carry no `[[` placeholder.
- **One zip of everything** (`open-floor-plan-examples.zip`, built with `fflate`,
  a dev dependency) holds every download and a README with the licence, which
  the Gridsnap, OpenCalque and Sweet Home 3D files cannot carry. Its entries have a fixed
  date, so a rebuild writes the same bytes. `verify-dist` checks it holds every
  other download.
- **Downloads are counted** in production: each link carries
  `data-goatcounter-click="download/<file>"`, which GoatCounter's `count.js`
  binds on load and sends as an event. Clicks on the page only, not direct
  fetches of a file's address. The privacy page says so while this page is built.
- **The views** after the OFP drawing are screenshots committed as
  `public/images/examples/<plan>-<editor>-<2d|3d>.webp`, shown where present.
- `examples` is no longer a reserved slug: its folder holds only addresses
  below it. `tests/pages.test.mjs` fails if any page's folder gains an index.
