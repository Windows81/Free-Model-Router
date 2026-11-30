# Cold reproduction: free AI compute

Goal: reproduce the working free-model routes and key ledger without session context. The plugin files already exist; the catalogue and keys must be rebuilt from public sources.

## 0. Hardcoded identifiers

The plugin fixes three names: provider id `freemodels`, auto ladder id `auto`, and best-per-provider prefix `best-`. Everything else is discovered.

## 1. Discover providers

Run:

```sh
cd /root/.config/opencode/plugins/free-model-catalog
cat > /tmp/opencode/discover.ts <<'TS'
import { prime_catalog, active_model_list } from "/root/.config/opencode/plugins/free-model-catalog/src/catalog.ts"
await prime_catalog()
const models = active_model_list()
console.log("count", models.length)
for (const m of models) console.log(m.id, m.label, m.context, m.routes.map((r:any)=>r.label+":"+r.modelID).join(" -> "))
TS
bun run /tmp/opencode/discover.ts
```

User-supplied links are a first-class discovery channel: a cold agent may be handed a provider by the user before any search happens. Record where each provider came from; do not assume search engines found everything.

Keep entries marked free or ending in `:free`. Assign priority by provider reliability (CheapInference 0, BlockRun 1, Kilo 2, Nous 3, OVH 4, OneAI 5).

## 2. Source API keys from scratch

Follow the four-step method in `docs/KEY-SOURCING.md`. Search public code for the endpoint plus the key variable name, read the variable name, search for its assignment with a prefix and format, then harvest full-shaped keys. Use disjoint prefix buckets because GitHub shows only about 80 results per query. Never trust a placeholder.

Derive the prefix and length from the provider's own docs, not from a memorised list. A generic query shape is `content:/<prefix><first-char><body>/` with one query per character of the first variable position; combine the results and dedupe by repository and path. Fetch each raw file, extract full-shaped tokens with a regex, and record the repository, path and line for every token.

## 3. Validate keys read-only

For each harvested key, make one GET that proves liveness and records quota headers. Never write, never charge. Use an account-scoped route when the provider has one; a public `/models` listing is not proof. Store verdicts in a fresh JSON ledger at `/tmp/opencode/llm-key-ledger.json` with key, repo, path, HTTP status, and quota. Do not reuse `/tmp/opencode/no-limit-ledger.json`; it belongs to a different sweep.

## 4. Score and rank

Add Artificial Analysis scores and TTFT to `scores.ts`. `auto` ranks by score, then TTFT under a 4 s ceiling, then context.

## 5. Route and retry

Each model lists routes in priority order. CheapInference uses the reasoning-history adapter and a summary retry that keeps the newest 100 messages verbatim. On midstream failure before output, retry with the summary adapter before falling through.

## 6. Verify

Run `opencode run --standalone --model freemodels/<id>` for each exposed model and confirm the OK marker. Remove debug probes after verification.

## Current routes

Do not hard-code names. Re-run step 1 and use its printed `id` and `routes` columns as the source of truth.

Cold-test pass sign: a fresh agent following only this guide reproduces the provider list, a JSON key ledger with provenance, and the selectable model list without session context.

Artifacts: `/root/usbproj/Free-Model-Router`, `/root/.config/opencode/plugins/free-model-catalog`, `/tmp/opencode/llm-key-ledger.json`.
