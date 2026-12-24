// Guard: one placeholder host across every install/config example, and every
// $schema ref either resolves inside the repo or names a URL that actually
// exists — never a phantom phlix.dev document.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR.
//
// WHY THIS FILE EXISTS
// --------------------
// Finding website-034 (Low), S-web-033: the install examples shipped three
// spellings of the same placeholder (`phlix.example.com` on 57 carriers,
// `yourdomain.com` on two, `your-domain.com` on one) and the config example on
// sites/ricochet/docs.html invented `phlix.yourdomain.com` / `admin@yourdomain.com`.
// Worse, two $schema refs pointed at documents that have never existed:
// `https://phlix.dev/schema/font-sources-1.json` (shared/data/font-sources.json
// and its generator) and `https://phlix.dev/plugin-manifest/v1` (the plugin
// contract card on sites/pop-art-explosion/plugins.html). phlix.dev is not a
// hosted property, so a shipped page and a machine-readable registry were both
// directing readers to fetch a schema that cannot be fetched.
//
// THE CURES
// ---------
//   1. `phlix.example.com` is the single placeholder host for examples; the
//      admin-email partner stays `you@example.com` (RFC 2606 reserved, like
//      example.com — `yourdomain.com` is a registered domain, so it is not a
//      legal placeholder).
//   2. The font registry's `$schema` is now the RELATIVE ref
//      `./font-sources-1.schema.json`, which resolves to a real committed file
//      beside it. `shared/data/` is never published (tools/build.mjs copies
//      only `shared/assets`), so the ref is in-repo-true, not deploy-true —
//      which is exactly what a registry `$schema` is for: editor/tooling
//      validation against the shape the repo owns.
//   3. The plugin card cites the manifest schema as a machine-fetchable
//      document: raw.githubusercontent.com/detain/phlix-shared/master/schemas/
//      manifest.schema.json (returns the JSON itself; the blob/ HTML view is a
//      page, not a $schema target, and the r1 landing's blob/main URL 404'd —
//      no detain repo has a `main` branch). The real `plugin.json` contract
//      carries NO `$schema` key at all, so the card now also says in prose
//      that the line is illustrative.
//
// WHAT THIS FILE ASSERTS
// --------------------
//   A. the placeholder sweep: every host-shaped value after `--domain` in the
//      example corpus is `phlix.example.com`, and no deviant token survives
//      anywhere in the corpus (conviction arms below prove the arms have teeth).
//   B. the registry ref: `shared/data/font-sources.json` carries a relative
//      `$schema` whose target exists in-repo, and the generator in
//      tools/vendor-fonts.mjs writes that same ref — so `--sources` cannot
//      regenerate the phantom URL back into the committed file.
//   C. the schema is real and true: the shipped schema document parses, and the
//      REAL registry validates against it under a subset validator implemented
//      here; the conviction legs break the registry four ways and each break
//      must be caught. Drift is loud at the source too: tools/vendor-fonts.mjs
//      --sources records a problem (non-zero exit) for every face it cannot
//      give the required sha256, so a regenerated registry is either valid or
//      flagged — never silently invalid.
//   D. no phantom host: no shipped source under sites/, shared/ or tools/ (and
//      no root page) mentions phlix.dev. Internal review notes are invisible to
//      this arm because the corpus is extension-scoped (*.html, *.json, *.mjs)
//      — every note under sites/*/reviews/ is .md, and build.mjs skips the
//      whole `reviews` directory at publish time (tools/build.mjs:1133), so
//      REVIEW.md's quotation of the fabricated-domain finding cannot convict.
//   E. fetchable-branch law (armed on resolvability class, not on a host
//      string): every github.com/detain/.../blob|tree/<ref> in a shipped page
//      or shared JSON must name `master` — no detain repo has a `main` branch,
//      so blob/main is exactly the phantom-document defect website-034 is
//      about, wearing a GitHub costume — and every raw.githubusercontent.com/
//      detain/... ref must be `master` or a v-pinned tag. Swapping one
//      unfetchable host for another can no longer pass silently.
//
//   RESERVED-SLOT DECISION (r1 minor): `hub.example.com` (sites/*/hub.html) and
//   `http://localhost:7777` (sites/storm-chaser/docs.html) are a separate,
//   legitimate convention, not drift: example.com is RFC 2606 reserved (so
//   hub.example.com resolves nowhere real, by design) and localhost is the
//   loopback name a reader actually types. `your-server` and `your-host` are
//   neither — they are unreserved invented hosts — so the sweep netted them
//   alongside yourdomain.com and arm A keeps them out.

import { deepStrictEqual, match, ok, strictEqual } from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { globSync } from 'glob';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The example corpus: shipped pages + the shared content SSOT. dist/ is build
// output (regenerated from these sources) and is not edited by hand.
const CORPUS = [
  ...globSync('sites/**/*.html', { cwd: ROOT }),
  ...globSync('shared/**/*.json', { cwd: ROOT }),
  'index.html',
];

const PLACEHOLDER_HOST = 'phlix.example.com';
const PLACEHOLDER_EMAIL = 'you@example.com';

// Tokens this step standardized away. A reintroduction is the regression.
// r1 minor added `your-server`/`your-host`: invented hosts that are neither
// RFC 2606 reserved (like phlix.example.com) nor the real loopback name (like
// localhost), so they belong to the same deviant family as yourdomain.com.
const DEVIANT_HOSTS = [
  'yourdomain.com',
  'your-domain.com',
  'admin@yourdomain.com',
  'phlix.yourdomain.com',
  'your-server',
  'your-host',
];

/** Read a corpus file (relative to ROOT). */
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

// A host-shaped value following `--domain ` on the same line. Bare prose
// mentions ("optional HTTPS via --domain and --admin-email") carry no value
// and must not match, so the shape test requires a dot.
const DOMAIN_VALUE = /--domain\s+([A-Za-z0-9][A-Za-z0-9-]*(?:\.[A-Za-z0-9-]+)+)/g;

function corpusMatches(re) {
  const hits = [];
  for (const rel of CORPUS) {
    for (const m of read(rel).matchAll(re)) {
      hits.push([rel, m[1] ?? m[0]]);
    }
  }
  return hits;
}

/* ── A. the placeholder sweep ───────────────────────────────────────────── */

describe('placeholder host convention (website-034 / S-web-033)', () => {
  it('ships exactly one --domain placeholder value across the corpus', () => {
    const offenders = corpusMatches(DOMAIN_VALUE).filter(([, host]) => host !== PLACEHOLDER_HOST);
    deepStrictEqual(
      offenders,
      [],
      `--domain values must all be ${PLACEHOLDER_HOST}: ${JSON.stringify(offenders)}`,
    );
    ok(
      corpusMatches(DOMAIN_VALUE).length >= 50,
      'the arm must be scanning a populated corpus, not a vacuous one',
    );
  });

  it('keeps the admin-email partner at the RFC 2606 reserved placeholder', () => {
    // Only email-shaped values count: prose mentions like "via --domain and
    // --admin-email." carry no value and must not match.
    const offenders = corpusMatches(/--admin-email\s+([^\s<"]*@[^"\s<]+)/g).filter(
      ([, email]) => email !== PLACEHOLDER_EMAIL,
    );
    deepStrictEqual(
      offenders,
      [],
      `--admin-email values must all be ${PLACEHOLDER_EMAIL}: ${JSON.stringify(offenders)}`,
    );
  });

  it('nets every deviant host spelling, wherever it hides', () => {
    for (const token of DEVIANT_HOSTS) {
      const hits = CORPUS.filter((rel) => read(rel).includes(token));
      deepStrictEqual(hits, [], `${token} must not appear in the example corpus`);
    }
  });

  it('has teeth: the deviant spellings the sweep just cured WOULD convict', () => {
    // Same law, applied to the pre-step text. Without this arm, a regex that
    // never matched anything would "pass" forever.
    const cured = [
      '<code>--domain yourdomain.com --admin-email you@example.com</code>', // mega-man / pixel-quest era
      'bash -s -- --domain your-domain.com --admin-email you@example.com', // marina-breeze era
      "define('SITE_URL', 'https://phlix.yourdomain.com');", // ricochet/docs.html era
    ];
    for (const sample of cured) {
      const hosts = [...sample.matchAll(DOMAIN_VALUE)].map((m) => m[1]);
      const convicted = hosts.length
        ? hosts.filter((h) => h !== PLACEHOLDER_HOST)
        : [sample.match(/phlix\.yourdomain\.com/) && 'phlix.yourdomain.com'].filter(Boolean);
      ok(convicted.length >= 1, `the sweep must convict this pre-step carrier: ${sample}`);
    }
    const honest = '<code>--domain phlix.example.com --admin-email you@example.com</code>';
    strictEqual(
      [...honest.matchAll(DOMAIN_VALUE)].filter((m) => m[1] !== PLACEHOLDER_HOST).length,
      0,
    );
    // r1 minor: the netted-token arms must also have teeth for the hosts the
    // first round left unnetted — these pre-r1 strings must each contain a
    // token the net now carries.
    const netted = [
      'starts the service at <code>http://your-server:8096</code>',
      'your server is at <code>http://your-host:8096</code>',
    ];
    for (const sample of netted) {
      ok(
        DEVIANT_HOSTS.some((t) => sample.includes(t)),
        `the token net must convict this pre-r1 host: ${sample}`,
      );
    }
  });
});

/* ── B. the registry ref resolves in-repo, and the generator agrees ─────── */

describe('font-sources $schema is local-resolvable', () => {
  it('the committed registry refs a file that exists beside it', () => {
    const registry = JSON.parse(read('shared/data/font-sources.json'));
    match(
      registry.$schema,
      /^\.\/[A-Za-z0-9._-]+\.json$/,
      '$schema must be a relative ref into the repo, not a hosted URL',
    );
    const target = resolve(ROOT, 'shared/data', registry.$schema);
    ok(
      existsSync(target),
      `registry $schema resolves to ${registry.$schema}, which is not in shared/data/`,
    );
  });

  it('the generator writes the same relative ref (--sources cannot regenerate the phantom URL)', () => {
    const gen = read('tools/vendor-fonts.mjs');
    ok(
      gen.includes(`$schema: './font-sources-1.schema.json'`),
      'tools/vendor-fonts.mjs must emit the relative $schema the committed registry carries',
    );
    ok(!gen.includes('phlix.dev'), 'the generator must not reintroduce a phlix.dev schema URL');
  });
});

/* ── C. the shipped schema document is real and the registry obeys it ───── */

// A deliberately small draft-2020-12 subset validator: enough of the keywords
// the shipped schema uses to EXECUTE it against the data. The point is that
// schema and registry cannot drift silently — a validator that only trusted
// the schema's prose would be the same "documented but unchecked" failure the
// finding is about.
const SUBSET_KEYWORDS = new Set([
  '$schema',
  '$id',
  'title',
  'description',
  '$defs',
  '$ref',
  'type',
  'const',
  'enum',
  'required',
  'properties',
  'additionalProperties',
  'propertyNames',
  'patternProperties',
  'minProperties',
  'items',
  'prefixItems',
  'minItems',
  'pattern',
  'minLength',
  'oneOf',
  'anyOf',
  'allOf',
]);

function resolveRef(ref, root) {
  match(ref, /^#\/\$defs\/[A-Za-z0-9_-]+$/, 'this guard only supports local #/$defs/* refs');
  return root.$defs[ref.slice('#/$defs/'.length)];
}

function typeOk(t, data) {
  switch (t) {
    case 'object':
      return typeof data === 'object' && data !== null && !Array.isArray(data);
    case 'array':
      return Array.isArray(data);
    case 'string':
      return typeof data === 'string';
    case 'number':
      return typeof data === 'number' && Number.isFinite(data);
    case 'integer':
      return Number.isInteger(data);
    case 'boolean':
      return typeof data === 'boolean';
    case 'null':
      return data === null;
    default:
      throw new Error(`subset validator: unsupported type "${t}"`);
  }
}

/** Validate `data` against `schema`; returns an array of "path: message" errors. */
function validate(schema, data, root, at = '') {
  const errs = [];
  for (const key of Object.keys(schema)) {
    if (!SUBSET_KEYWORDS.has(key))
      throw new Error(
        `subset validator: unsupported keyword "${key}" — extend the validator, never skip the check`,
      );
  }
  if (schema.$ref) return validate(resolveRef(schema.$ref, root), data, root, at);

  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => typeOk(t, data))) errs.push(`${at}: type, expected ${types.join('|')}`);
  }
  if (schema.const !== undefined && data !== schema.const)
    errs.push(`${at}: const ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(data)) errs.push(`${at}: not in enum`);
  if (typeof data === 'string') {
    if (schema.pattern && !new RegExp(schema.pattern).test(data))
      errs.push(`${at}: pattern ${schema.pattern}`);
    if (schema.minLength != null && data.length < schema.minLength) errs.push(`${at}: minLength`);
  }
  if (Array.isArray(data)) {
    if (schema.minItems != null && data.length < schema.minItems) errs.push(`${at}: minItems`);
    if (schema.items)
      data.forEach((el, i) => errs.push(...validate(schema.items, el, root, `${at}[${i}]`)));
  }
  if (typeOk('object', data)) {
    for (const req of schema.required ?? []) {
      if (!(req in data)) errs.push(`${at}: missing required "${req}"`);
    }
    if (schema.minProperties != null && Object.keys(data).length < schema.minProperties)
      errs.push(`${at}: minProperties`);
    if (schema.propertyNames) {
      for (const name of Object.keys(data))
        errs.push(...validate(schema.propertyNames, name, root, `${at}.<name ${name}>`));
    }
    const props = schema.properties ?? {};
    for (const [k, v] of Object.entries(data)) {
      if (props[k]) errs.push(...validate(props[k], v, root, `${at}.${k}`));
      else if (schema.additionalProperties === false)
        errs.push(`${at}: additional property "${k}"`);
      else if (typeof schema.additionalProperties === 'object')
        errs.push(...validate(schema.additionalProperties, v, root, `${at}.${k}`));
    }
  }
  if (schema.oneOf) {
    const hits = schema.oneOf.filter((branch) => validate(branch, data, root, at).length === 0);
    if (hits.length !== 1)
      errs.push(`${at}: oneOf matched ${hits.length} branches, expected exactly 1`);
  }
  return errs;
}

describe('font-sources schema is real and the registry obeys it', () => {
  const registry = JSON.parse(read('shared/data/font-sources.json'));
  const schema = JSON.parse(read('shared/data/font-sources-1.schema.json'));

  it('the schema document is itself a draft 2020-12 schema', () => {
    strictEqual(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
    ok(
      schema.$defs?.family && schema.$defs?.face,
      'the family/face definitions the registry refs must exist',
    );
    strictEqual(
      registry.$schema,
      `./${schema.$id}`,
      '$id must equal the file name the registry ref resolves to',
    );
  });

  it('the real registry validates clean against the shipped schema', () => {
    deepStrictEqual(validate(schema, registry, schema), []);
  });

  it('has teeth: four breaks of the registry each convict', () => {
    const cases = [
      [
        'a hosted phantom ref',
        (r) => {
          r.$schema = 'https://phlix.dev/schema/font-sources-1.json';
        },
        /\$schema|pattern|const/,
      ],
      [
        'a face with a truncated digest',
        (r) => {
          Object.values(r.families)[0].faces[
            Object.keys(Object.values(r.families)[0].faces)[0]
          ].sha256 = 'deadbeef';
        },
        /sha256/,
      ],
      [
        'an unknown top-level key',
        (r) => {
          r.extra = true;
        },
        /additional property "extra"/,
      ],
      [
        'a family missing its licence',
        (r) => {
          delete Object.values(r.families)[0].licence;
        },
        /missing required "licence"/,
      ],
    ];
    for (const [label, mutate, expect] of cases) {
      const broken = structuredClone(registry);
      mutate(broken);
      const errs = validate(schema, broken, schema);
      ok(errs.length >= 1, `conviction leg "${label}" caught nothing`);
      match(
        errs.join('\n'),
        expect,
        `conviction leg "${label}" convicted for the wrong reason: ${errs[0]}`,
      );
    }
  });
});

/* ── D. no phantom host in shipped sources ──────────────────────────────── */

describe('no shipped source points at the phantom phlix.dev host', () => {
  it('sites/, shared/, tools/ and the root pages are clean', () => {
    const corpus = [
      ...globSync('sites/**/*.html', { cwd: ROOT }),
      ...globSync('shared/**/*', { cwd: ROOT }).filter((f) => f.endsWith('.json')),
      ...globSync('tools/**/*.mjs', { cwd: ROOT }),
      ...globSync('*.html', { cwd: ROOT }),
    ];
    const hits = corpus.filter((rel) => read(rel).includes('phlix.dev'));
    deepStrictEqual(
      hits,
      [],
      'phlix.dev is not a hosted property — no shipped file may direct a reader there',
    );
  });
});

/* ── E. fetchable-branch law: arm on resolvability, not on a host string ─── */

// The r1 major: the plugin card's $schema was swapped from the never-hosted
// phlix.dev URL to github.com/detain/phlix-shared/blob/main/... — and no
// detain repo has a `main` branch (git ls-remote shows refs/heads/master
// alone), so the "cure" 404'd just like the phantom. A literal `phlix.dev`
// string test cannot see that class: it fires on the host name, not on
// whether what a reader is directed to fetch actually resolves. This arm
// closes the hole for the whole GitHub-ref family.
const BLOB_REF = /github\.com\/detain\/[A-Za-z0-9._-]+\/(?:blob|tree)\/([A-Za-z0-9._-]+)/g;
const RAW_DETAIN_REF = /raw\.githubusercontent\.com\/detain\/[A-Za-z0-9._-]+\/([A-Za-z0-9._-]+)/g;

function detainRefHits(re) {
  const hits = [];
  for (const rel of CORPUS) {
    for (const m of read(rel).matchAll(re)) {
      hits.push([rel, m[1]]);
    }
  }
  return hits;
}

describe('every github.com/detain ref in a shipped page names a branch that exists', () => {
  it('no blob/tree ref uses the main branch — no detain repo has one', () => {
    const offenders = detainRefHits(BLOB_REF).filter(([, ref]) => ref !== 'master');
    deepStrictEqual(
      offenders,
      [],
      `github.com/detain/* has no "main" branch (only master); a blob/main URL is an unfetchable schema, the same defect website-034 is about: ${JSON.stringify(offenders)}`,
    );
    ok(
      detainRefHits(BLOB_REF).length >= 100,
      'the arm must be scanning a populated corpus, not a vacuous one',
    );
  });

  it('every raw.githubusercontent.com/detain ref is master or a v-pinned tag', () => {
    const offenders = detainRefHits(RAW_DETAIN_REF).filter(
      ([, ref]) => ref !== 'master' && !/^v[0-9]/.test(ref),
    );
    deepStrictEqual(
      offenders,
      [],
      `raw refs must be master or a v-pinned tag: ${JSON.stringify(offenders)}`,
    );
  });

  it('has teeth: the r1 landing blob/main URL and the original phlix.dev URL both convict', () => {
    // The exact string that landed in f93ee895 must convict this arm — that is
    // the regression it was written for.
    const r1Landing =
      'https://github.com/detain/phlix-shared/blob/main/schemas/manifest.schema.json';
    strictEqual([...r1Landing.matchAll(BLOB_REF)].filter((m) => m[1] !== 'master').length, 1);
    // The cure string must pass.
    const cure =
      'https://raw.githubusercontent.com/detain/phlix-shared/master/schemas/manifest.schema.json';
    strictEqual(
      [...cure.matchAll(RAW_DETAIN_REF)].filter((m) => m[1] !== 'master' && !/^v[0-9]/.test(m[1]))
        .length,
      0,
    );
    // A tag-pinned installer URL (the install-command family) must pass too.
    const tagPinned =
      'https://raw.githubusercontent.com/detain/phlix-server/v1.2.3/scripts/install.sh';
    strictEqual(
      [...tagPinned.matchAll(RAW_DETAIN_REF)].filter(
        (m) => m[1] !== 'master' && !/^v[0-9]/.test(m[1]),
      ).length,
      0,
    );
    // And the plugin card must now cite the machine-fetchable document, not a
    // GitHub HTML page: a $schema value must return JSON.
    const card = read('sites/pop-art-explosion/plugins.html');
    ok(
      card.includes(
        'raw.githubusercontent.com/detain/phlix-shared/master/schemas/manifest.schema.json',
      ),
      'the plugin contract card must cite the raw (JSON-returning) manifest schema URL on master',
    );
    ok(!card.includes('blob/main'), 'the plugin contract card must not cite a blob/main URL');
  });
});
