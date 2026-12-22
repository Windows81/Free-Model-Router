# Key-shape regex suite

Family-agnostic regexes that flag files carrying a working key from the
free-model-catalog ledger. The suite matches by **shape**, never by provider
name, so a key from a gateway we have never seen is caught as long as its
shape is one that working families use.

## Files

| File | Role |
|---|---|
| `src/key-regex.js` | the suite: 9 strict + 8 loose shapes, guarded `scan()`, GitHub export |
| `scripts/keyregex-test.mjs` | validation: ledger recall, provenance corpus, decoy precision |
| `scripts/keyregex-corpus.mjs` | downloads provenance files + writes local decoys |
| `scripts/keyregex-gh.mjs` | launches the suite on GitHub code search, extracts NEW hosts, probes them |

## Shapes

Strict (distinctive prefix, near-zero false positives):

| Shape | Covers |
|---|---|
| `sk-<word>-<token>{30,64}` | xkiro, openpaths, folkrouter, nararouter, merkium, cheapllm, wowrouter, airforce |
| `sk_<word>_<token>{40,64}` | mixlayer, kitani |
| `<word>-<token>{40,80}` | llmtr, felo, freeinference |
| `<word>_<token>{30,80}` | freeai, zrouter |
| `<word>_live_<hex>{32,64}` | cheapinference, opengateway |
| `<word>_public_<word>` | nextrouter |
| `nvapi-<token>{50,70}` | nvidia |
| `hex32.alnum16` | zhipuai |
| `sk-<hex32>` | fraunhofer |

Loose (no distinctive prefix, measured false-positive load):

| Shape | Covers | Known cost |
|---|---|---|
| `sk-<alnum>{18,24}` | 24-char nous key | masked 31-char tails excluded |
| `sk-<alnum>{32,48}` | sensenova, nous, agnes, bansos | matches OpenAI classic sk-48 |
| bare `{24,32,40,48}` alnum | gitcode, mistral, cohere, crowllm | matches any standalone token of that length |
| UUID | codebuff | matches every UUID |
| JWT | kilo | matches every auth JWT |

## Guards

Local suite: alnum boundaries on both ends (a 32-hex slice inside a 48-char
base64 blob does not match bare-32) and an anti-placeholder lookahead. The
placeholder guard rejects three filler shapes: an 8+ run of one repeated
character (`sk-xxxxx...`), an 8+ sequential run of digits or letters either
direction and case (`1234567890`, `abcdefgh`, `ZYXWVUTS`), and a 10+
alternating letter-digit run (`a1b2c3d4e5`, `q1w2e3r4t5` keyboard-walk).

## Validation

```sh
bun scripts/keyregex-corpus.mjs /tmp/opencode/keyregex-corpus
bun scripts/keyregex-test.mjs /tmp/opencode/keyregex-corpus
```

Gates (all pass, 2026-12-22): 100% recall on every ledger key across 28
families; all 17 downloaded provenance files flagged; 0 of 12 foreign decoys
matched; same-shape decoys (dead/foreign keys whose shape is a working
family's) hit as expected.

## GitHub code search

GitHub's regex engine (RE2) rejects look-around and backreferences, so the
`GH` export in `src/key-regex.js` cannot carry the local lookbehind boundary
or the backreference placeholder guard. It keeps the `\b` word-boundary
anchors, which RE2 accepts: an unanchored `[A-Za-z0-9]{32}` matches inside any
URL or base64 blob, and `\b` on both ends cuts that noise (measured by the
GitHub skill: `content:/\bint\b/` dropped 3.4k files to 1.9k).

The sweeper runs each shape through `ghcs`, downloads result files, re-checks
them with the guarded suite, extracts the host each file points at, diffs
against the known ledger hosts, and probes every NEW host with the file's own
key. A host is ALIVE only when `/v1/models` returns an OpenAI-shaped list
(`data[]` of objects with `id`) AND the chat completion returns real `choices`
— a Caddy stub answering empty 200s to every path is correctly rejected.

### Sound pairing (design fix, 2026-12-22)

An earlier sweep probed 157 NEW hosts and found zero alive — but the pairing
logic was unsound. A file with 3 keys and 4 hosts produced one probe per host,
always with the *first* key, which could belong to a different provider in the
same file. Files with `keys=0` still contributed hosts, probed as
`Bearer undefined`, guaranteed to fail. Only 8 of 157 hosts were ever
legitimately probeable.

The probe now requires a **sound pair**: exactly one key AND one host in the
file, so the key and host belong to the same provider with certainty.
Multiple-key or multiple-host files are recorded as leads, never probed as
verdicts. A zero-alive result is only meaningful when every probed pair was
sound.

### Piecewise enumeration (`--split`)

GitHub samples broad queries: result counts cap at ~100+ and stop, so a single
`content:/[A-Za-z0-9]{32}/` query misses most matches. `--split` expands each
broad shape into five disjoint first-char buckets (`[0-9]`, `[a-f]`, `[g-z]`,
`[A-F]`, `[G-Z]`); every token lands in exactly one bucket, so the buckets sum
to the real total. Measured on `sk-short`: the single query reported 108
results, the five buckets sum to 406 — the sampled floor was hiding ~75% of
matches. The jwt and hex32-dot-alnum16 shapes are excluded from splitting
because their multi-class structure does not generalise to a first-char split.

```sh
bun scripts/keyregex-gh.mjs /tmp/opencode/gh-sweep --probe --split
```

GitHub code search only returns textual files, so no file-type filter is
applied; every result is downloaded and `scan()` decides.
