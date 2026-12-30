# CLAUDE.md — openfloorplan.net

The website for Open Floor Plan (OFP). Astro 5, Bun, static output deployed
to Cloudflare as a Worker with static assets only.

## Branches and deploys

- PRs go into `main`. `main` builds as a Cloudflare **Preview** (noindex),
  showing the next release with everything merged so far.
- `deploy` is production. Diarmid releases by bringing `deploy` up to
  `main`. Only a build of `deploy` goes live.
- Agents push feature branches and may open PRs into `main`; never push
  or merge `main` or `deploy` (the workspace branch policy blocks it).
  Diarmid merges and promotes.
- Every other pushed branch gets its own Preview at
  `<branch>-openfloorplan-net.diarmid-mackenzie.workers.dev`.

## The build: `bun run check`

Cloudflare's build command. It runs, in order, and stops at the first
failure: `scripts/fetch-converters.mjs` (stage the pinned converter sources),
`scripts/build-app.mjs` (build the in-browser converter and viewer), `bun test`
(unit tests, the engine's integration tests and the two-version fixture),
`scripts/fetch-versions.mjs`, `astro check`, `astro build`,
`scripts/write-edge-files.mjs`, `scripts/verify-dist.mjs`. It deletes
`dist/.check-passed` first and writes it last, so the deploy and preview
commands can be gated on it (`test -f dist/.check-passed && …`).

Every check distinguishes pass, fail and did-not-run, and treats
did-not-run as failure: `fetch-versions` fails on an empty version list or
a version with no files; `fetch-converters` fails on a pinned path with no
files; `build-app` fails if its scans read no input from any component; the
engine's tests fail on a missing or stale app build; `verify-dist` fails if
fewer assertions ran than expected. Keep it that way when adding checks.

`bun test` needs `--timeout 60000` or more when run on its own here: the
default 5 s fails for environmental reasons.

Run scripts with `bun`, not `node`.

## Published versions

`versions.json` lists every published version of the format, each pinned to
a commit of OpenScaleDrawing/OpenFloorPlan, with the SHA-256 of every file
the site publishes from it.

- **Files are read with `git cat-file blob`, never from a checkout or
  `git archive`.** On Windows with `core.autocrlf` those rewrite line
  endings, and the bytes would no longer be the tagged ones.
- **The hashes are not a second pin.** The commit already fixes the bytes;
  the hashes prove the files the site publishes are the stored bytes.
- `fetch-versions` checks, per version: the tag `v<version>` points at the
  recorded commit (peeled; `v0.0.1` is an annotated tag), every hash
  matches with nothing missing or extra, and the schema's `$id` is the
  address it is served at. Then it stages files under `generated/`.
- A published version never changes. A correction is a new version.

**Publishing a new version:** tag it in OpenFloorPlan as usual, then
`bun run versions:record <version> <full commit sha>` here (optionally
`--anchor <heading id>`) and open a PR with the `versions.json` diff.

Data paths all come from `src/data/paths.mjs` (`OFP_DATA_DIR`,
`OFP_OUT_DIR`), which is what lets the fixture build elsewhere. Read data
through it, and read generated files with `fs`, not `import.meta.glob`.

`OFP_REPO_DIR` points `fetch-versions` at a local OpenFloorPlan checkout
(from a worktree: `../../../OpenFloorPlan`); otherwise it clones the public
repo. A local tag check is not authoritative: the local checkout can lag a
tag moved on GitHub.

## The converter and viewer pages

`converters.json` pins four components (OFP's checks and schema, the SVG
renderer, the SimpleDraw converter, and the Gridsnap, OpenCalque and Sweet
Home 3D converters), each to one commit. `fetch-converters` stages them under
`toolsDir` (`OFP_TOOLS_DIR`, default `.tools/`) and `build-app` builds
`src/app/` against them. A pin off its repo's `main` fails a production build
and a build of `main`; elsewhere it is a warning, and `predev` passes
`--allow-unmerged-pins`. Move a pin with `bun run converters:record <component>
<sha>`. Local stores: `OFP_REPO_DIR`, `OFP_CONVERTERS_REPO_DIR`,
`OFP_LABS_REPO_DIR`. See DESIGN-NOTES "Converter pins".

Visitor-facing words the app sets at run time live in `src/app/copy/` only.

## Pages and the publishing switch

- The spec (`/spec/<v>/`) and the examples and conformance indexes are
  rendered from the staged Markdown by `src/lib/markdown.mjs`. Every relative
  link must be rewritten to a site address and every `#anchor` must match a
  heading, or the build fails naming it. Earlier versions get a "Superseded"
  notice and `noindex`.
- Audience pages are listed in `src/data/pages.mjs`. A page with
  `published: false` is built only in previews (`astro dev`, or a Cloudflare
  build of a branch other than `deploy`); in production it is not built,
  linked, or listed. Flipping it to `true` is the last commit of the page's
  copy PR, after Diarmid approves the words.
- Build mode comes from `src/data/mode.mjs` only. There is no override.
- GoatCounter is added only in production builds, once `site.goatcounterCode`
  is set.

## Standing rules

- **A published page's address never changes.** Add a redirect if a page
  must move.
- **Raw files are not in `public/`.** They are staged in `generated/raw/`
  and copied into the output after the build; `public/` holds committed
  files only and is never moved. In dev, `src/integrations/ofp.mjs` serves
  the staged files.
- "Is this `astro dev`?" comes from Astro's `command` (via
  `__OFP_ASTRO_DEV__`), never from `import.meta.env.DEV`, which can be set
  from the environment or a `.env` file.

## Dev annotations — review comments left on the running site

`bun run dev` adds a review tool to every page (the production build
contains none of it). Right-click inside a text selection to comment on that
text, or anywhere else to comment on the element under the cursor.
Shift+right-click gives the browser's own menu. The code is
`src/dev-annotations/`, copied from simpledraw-site.

Comments are saved to `.annotations/annotations.json` in the checkout
running the dev server (gitignored), or to the path in `ANNOTATIONS_FILE`.
The file is a JSON array; each record has `id`, `created`, `updated`,
`status` (`open` or `resolved`), `page`, `url`, `viewport`, `kind` (`text`
or `element`), `quote` (`exact`, `prefix`, `suffix`, `truncated`),
`selector`, `element`, `heading`, and `comment`.

When a comment is dealt with, set its `status` to `resolved` and leave the
record in place; never delete one. Resolve by `id`, only comments you have
read and acted on, never every open record in one pass. Keep the file valid
JSON: the dev server refuses to write to a file it cannot parse.
