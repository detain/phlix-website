# tools/retired/ — dead font fetchers (archived, not run)

These three one-off scripts predate the canonical font pipeline and do not work:

- `download-fonts.mjs`, `download-fonts-egyptian-dusk.mjs` — `import { request }
  from 'undici'` — a dependency the repo never declared, so every run died at
  module load. They also wrote into per-site `fonts/` directories that the kit
  pipeline no longer creates.
- `download-fonts-cottagecore.mjs` — additionally re-encodes upstream **native
  TTF** sources into WOFF2 with `ttf2woff2`. Under OFL-1.1 that output is a
  *Modified Version* of the font with naming and notice obligations the script
  never satisfies. The canonical pipeline avoids the problem by vendoring the
  upstream's own latin-subset WOFF2 binaries untouched.

The only supported path is `tools/vendor-fonts.mjs` (`--sources`, `--download`,
`--emit`, `--check`) over the committed registry `shared/data/font-sources.json`
— which pins a SHA-256 per face and verifies the pool against it on download and
on check. Kept here for reference only.
