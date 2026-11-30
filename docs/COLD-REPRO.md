# Cold reproduction: free AI compute

Goal: reproduce the working free-model routes and key ledger without session context. The plugin files may pre-exist for structure only; the catalogue and keys must be rebuilt from public sources.

The cold agent may inspect the plugin's file layout and route definitions only. Read adapter and discovery details from `docs/API-MAP.md`, not from `src/sources.ts`. Do not open `src/sources.ts` or any ledger left by an earlier run; they contain credential values. Every key in the rebuilt ledger has to come from public code harvested by the agent itself.

## 0. Hardcoded identifiers

The plugin fixes three names: provider id `freemodels`, auto ladder id `auto`, and best-per-provider prefix `best-`. Everything else is discovered.

## 1. Discover providers

Run:

```sh
cd /root/.config/opencode/plugins/free-model-catalog
cat > /tmp/opencode/discover.ts <<'TS'
import { prime_catalog, refresh_catalog, active_model_list } from "/root/.config/opencode/plugins/free-model-catalog/src/catalog.ts"
await prime_catalog()
await refresh_catalog()
const models = active_model_list()
console.log("count", models.length)
for (const m of models) console.log(m.id, m.label, m.context, m.routes.map((r:any)=>r.label+":"+r.modelID).join(" -> "))
TS
bun run /tmp/opencode/discover.ts
```

`refresh_catalog()` forces a live sweep of each provider's `/models` endpoint; `prime_catalog()` alone would only replay the cache and is not a cold rebuild.

Record where each provider originally came from, including user-supplied links, as provenance only. The cold agent must rediscover every provider independently from public sources; a supplied link is not a pass sign.

Keep entries marked free or ending in `:free`. Assign priority by provider reliability (CheapInference 0, BlockRun 1, Kilo 2, Nous 3, OVH 4, OneAI 5, Vireonix 6). A cold rebuild currently yields 24 discovered models and 25 selectable entries including `auto`.

## 2. Source API keys from scratch

Follow the four-step method in `docs/KEY-SOURCING.md`. Search public code for the endpoint plus the key variable name, read the variable name, search for its assignment with a prefix and format, then harvest full-shaped keys. Use disjoint prefix buckets because GitHub shows only about 80 results per query. Never trust a placeholder.

The worked example in `KEY-SOURCING.md` names two repositories and two keys. Treat it as illustration only: do not fetch those repositories or use those keys as sources. A cold rebuild must discover equivalent keys by its own searches.

Derive the prefix and length from the provider's own docs, not from a memorised list. A generic query shape is `content:/<prefix><first-char><body>/` with one query per character of the first variable position; combine the results and dedupe by repository and path. Fetch each raw file, extract full-shaped tokens with a regex, and record the repository, path and line for every token.

For an `sk-` provider, combine the provider domain with prefix buckets on the first character after `sk-`, fetch every matched raw file, and validate each extracted token against the provider's read-only route. Do not stop after one query and do not assume no public key exists; a single repo can publish a live key in a worker script while broad searches return mostly placeholders.

If those searches return only placeholders, search the web for the provider's current key format before concluding the provider has no public keys. A branded prefix such as `sk-<provider>-` will not match a bare `sk-` plus alphanumeric regex, and older keys in the plugin may use a different shape from newly issued ones.

GitHub is not the only public code network. Also check package registries and other code indexes: npm registry search (`https://registry.npmjs.org/-/v1/search?text=<provider>`) works unauthenticated and reveals provider SDK packages; Debian Code Search's `/grep` route works for literal strings. GitLab blob search returns 401 without authentication, searchcode.com's API returns 404, and Codeberg search rate-limits aggressively. Record which network produced each provider lead.

## 3. Validate keys read-only

For each harvested key, make one GET that proves liveness and records quota headers. Never write, never charge. Use an account-scoped route when the provider has one; a public `/models` listing is not proof. Where no account-scoped route exists, a deliberately tiny zero-cost generation (`max_tokens: 1`) is acceptable supplementary proof and must be recorded in a `proof` field. Store verdicts in a fresh JSON ledger at `/tmp/opencode/llm-key-ledger.json` with key, repo, path, HTTP status, and quota. Do not reuse `/tmp/opencode/no-limit-ledger.json`; it belongs to a different sweep.

A provider may have no harvestable public key. That is an honest result, not a failed rebuild — record zero live keys for that provider rather than borrowing a pre-existing key.

Overwrite the ledger file with the fresh result; do not validate or inherit a file left by an earlier run.

## 4. Score and rank

Add Artificial Analysis scores and TTFT to `scores.ts`. `auto` ranks by score, then TTFT under a 4 s ceiling, then context.

## 5. Route and retry

Each model lists routes in priority order. CheapInference uses the reasoning-history adapter and a summary retry that keeps the newest 100 messages verbatim. On midstream failure before output, retry with the summary adapter before falling through.

## 6. Verify

Run `opencode run --standalone --model freemodels/<id>` for each exposed model and confirm the OK marker. Remove debug probes after verification.

Known failure signatures are not rebuild failures: OVH 429, Vireonix intermittent refusal, and `step-3.7-flash` timing out are expected. A run with 20 OK and 5 such FAIL results is a pass if the model count is right.

A request for a short report never shrinks the guide. Complete every step, including verification, before reporting; the report format does not change the work.

## Current routes

Do not hard-code names. Re-run step 1 and use its printed `id` and `routes` columns as the source of truth.

Cold-test pass sign: a fresh agent following only this guide reproduces the provider list, a JSON key ledger with provenance, and the selectable model list without session context.

Artifacts: `/root/usbproj/Free-Model-Router`, `/root/.config/opencode/plugins/free-model-catalog`, `/tmp/opencode/llm-key-ledger.json`.
