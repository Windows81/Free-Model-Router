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

Guards on the local suite: alnum boundaries on both ends (a 32-hex slice
inside a 48-char base64 blob does not match bare-32) and an anti-placeholder
lookahead (8+ repeated characters is rejected).

## Validation

```sh
bun scripts/keyregex-corpus.mjs /tmp/opencode/keyregex-corpus
bun scripts/keyregex-test.mjs /tmp/opencode/keyregex-corpus
```

Gates (all pass, 2026-12-22): 100% recall on every ledger key across 28
families; all 17 downloaded provenance files flagged; 0 of 7 foreign decoys
matched; same-shape decoys (dead/foreign keys whose shape is a working
family's) hit as expected.

## GitHub code search

GitHub's regex engine (RE2) rejects look-around and backreferences, so the
`GH` export in `src/key-regex.js` is the same 13 shapes with guards stripped.
The sweeper runs each shape through `ghcs`, downloads result files, re-checks
them with the guarded suite, extracts the host each file points at, diffs
against the known ledger hosts, and probes every NEW host with the file's own
key (`GET /v1/models`, then a 5-token chat completion). New hosts that answer
are the actual win: they are gateways the ledger does not know about yet.

```sh
bun scripts/keyregex-gh.mjs /tmp/opencode/gh-sweep --probe
```

GitHub code search only returns textual files, so no file-type filter is
applied; every result is downloaded and `scan()` decides.
