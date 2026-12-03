# Fonts — managed by the shared pool, not by hand

Do not place font files in this directory and do not download families from
fonts.google.com manually. This site's typography is served from the shared,
de-duplicated WOFF2 pool at `shared/assets/fonts/`, vendored and published
(`tools/build.mjs` copies it to `/assets/fonts/` in the build) by the font
registry `tools/vendor-fonts.mjs`, driven by `brand-kits/neon-blossom.js`
`fonts{}`.

To (re)generate this site's faces and wire the `@font-face` block into
`css/base.css`:

    node tools/vendor-fonts.mjs --download --emit --site neon-blossom

To verify this site's font state (zero unresolved `src`, zero external refs):

    node tools/vendor-fonts.mjs --check --site neon-blossom

License: the pool families are SIL OFL 1.1; notices live in
`THIRD-PARTY-NOTICES.md` and `shared/assets/fonts/OFL.txt`.
