# docs/history/ — archived artefacts of the removed `variants/` pipeline

- `brand-kits.json` — the 25-entry `NN-name-N` variant registry (carries its own
  `$legacy` banner). `variants/` was deleted 2026-06-30; `tools/build.mjs` never
  reads this file. Only the archived legacy tools `tools/render.mjs` and
  `tools/scaffold-new-variants.mjs` still load it, from this directory. Real
  sources of truth: `brand-kits/*.js` (pinned by `brand-kits/expected-kits.json`)
  and `sites/<slug>/`.
- `color-brutalist.worklog.md` — design worklog for a `color-brutalist` kit that
  was never authored; no `brand-kits/color-brutalist.js` exists and no
  `sites/color-brutalist/` tree exists, so it sat orphaned under `brand-kits/`
  where kit walkers and humans would mistake it for live kit material. The two
  other worklogs that do have real kits (`autumn-harvest`, `dia-de-muertos`)
  remain next to their kits under `brand-kits/`.
