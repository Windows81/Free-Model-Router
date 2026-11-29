# Free-Model-Router

Everything needed to rebuild, from an empty machine, the free-model router that runs inside OpenCode: how the endpoints were found, how each endpoint was verified, how the plugin merges the endpoints into one list, and the exact request repair that each gateway demands.

This is not a list of links. A link is a claim, and a claim is not access. Every provider in this repository answered a real generation call before the provider earned a route.

## What this is

The OpenCode plugin `free-model-catalog` registers a provider with the id `freemodels`. The provider exposes two kinds of entry:

- **One entry per model.** `freemodels/beam`, `freemodels/deepseek-v4.1-flash-1017`, `freemodels/hy4-flash` and the rest of the discovered catalogue, each individually selectable.
- **One router entry.** `freemodels/auto`, a quality ladder that tries the strongest measured model first.

A model that several gateways serve appears once. Beam Free arrives from CheapInference and from Kilo, so the catalogue exposes one `beam` entry whose ordered route chain is CheapInference first and Kilo second.

Selecting a model opens one upstream. The streamer consumes the whole response and moves to the next route only after a failure. Inference never fans out.

## The three rules that shaped the router

1. **A `/models` response is not proof of generation.** Only a real reply counts. `probe.py gen` sends `Reply with exactly: OK` and treats the literal `OK` in the body as the only pass.
2. **A provider qualifies only with 200,000 tokens of context and 5,000,000 tokens per day**, or the equivalent in replies or agent hours. A request cap is not a token quota. A per-minute limit is not a daily allowance.
3. **Quota-free providers come first.** CheapInference sits at priority 0 because 50 concurrent probes returned 200 with no rate-limit headers. BlockRun, Kilo, Nous, One AI, OVH and Vireonix follow in that order.

## How a request travels

```
OpenCode  freemodels/beam           freemodels/auto
                │                        │
                │                 compare_by_preference()
                │                 (AA score, unscored after,
                │                  TTFT over 4 s demoted)
                ▼                        ▼
        routes_for_model(model_id) ── ordered route chain
                │
                │  beam → cheapinference first, kilo second
                ▼
        open_upstream_stream()
                ├─ adaptRequest(body)          route-owned repair
                ├─ POST {baseURL}/chat/completions
                ├─ HTTP 400? → retryOn400(body) once
                ├─ 120 s of silence → abort this route
                └─ failure before any token → next route
```

The streamer walks the chain in order. A route that fails before emitting a token costs one attempt. A route that emits a token and then stalls costs 120 seconds of silence, and then the next route is tried.

## Provider ledger, verified 29 November 2026

| Priority | Provider | Access | Free detection | Quota | Gateway quirk |
|---|---|---|---|---|---|
| 0 | CheapInference | key `ci_live_…` | `is_free === true` or id ends `:free` | no per-minute throttle observed in 50 concurrent probes | Beam rejects assistant history without `reasoning_content`; long tool history gets a generic 400 |
| 1 | BlockRun | keyless | `billing_mode === "free"` | 300 requests/hour/IP | 500 s overall deadline on a free stream; prompts may train upstream |
| 2 | Kilo | keyless | `isFree === true` or id ends `:free` | 200 requests/hour/IP | `PROMOTION_MODEL_LIMIT_REACHED` when the account promotion cap is hit |
| 3 | Nous | key `sk-…` | id ends `:free` | 400 requests/min, 16,800/hour, 2M tokens/min | a free chat request without `tags: ["user=opencode"]` returns 400 |
| 4 | One AI | key `sk-…` | static route | — | no readable free catalogue, so the route is hand-written |
| 5 | OVH Kepler | keyless | static route | ~2 requests/min/IP/model | no free catalogue endpoint, so the route is hand-written |
| 6 | Vireonix | keyless | static route, upstream id `auto` | 20M input + 200K output/hour/IP | intermittent 403 responses |

The full ledger, including every model id, context window, last-verified date and the two harvested CheapInference keys with their provenance, is in [`docs/PROVIDERS.md`](docs/PROVIDERS.md).

## Repository layout

```
plugin/                 the working plugin, copied verbatim from the machine that runs it
  index.ts              registration, model list, background refresh
  src/sources.ts        base URLs, API keys, request adapters, source definitions
  src/catalog.ts        discovery orchestration, route selection, 200k gate
  src/merge.ts          canonicalisation, duplicate folding, route ordering
  src/scores.ts         Artificial Analysis scores and the TTFT ceiling
  src/client.ts         the LanguageModelV3 wrapper
  shared/               generic discovery, cache, streaming and the route chain
docs/
  API-MAP.md            cold-start map of every file, type and data flow
  PROVIDERS.md          the verified provider ledger
  ADD-A-PROVIDER.md     the nine-step recipe, with a worked example
  VERIFICATION.md       probe commands, verdicts and expected output
  SEARCH.md             discovery surfaces and search phrases in twelve languages
  KEY-SOURCING.md       how the API keys were found and validated
  api-map.html          the same map as an AMOLED page for a phone
scripts/probe.py        the durable probe tool, standard library only
```

## Quick start

The plugin targets OpenCode 2.x, with `bun` for the typecheck.

1. Copy `plugin/` to `/root/.config/opencode/plugins/free-model-catalog/`.
2. Add the directory to the `plugins` array in `/root/.config/opencode/opencode.json`.
3. Restart OpenCode.
4. Check the model list:

```sh
opencode models --standalone | grep freemodels
```

5. Check one real generation:

```sh
opencode run --standalone --archived --model freemodels/auto 'Reply with exactly: OK'
```

The first start reads the on-disk cache only, so no upstream can delay registration. The network sweep runs in the background and replaces the list through a second provider transform.

## Reproducing the collection from cold

The order matters. Skipping a step turns a live provider into a dead route that fails at the worst moment.

1. **Pull the tracker and save a dated snapshot.**

   ```sh
   python3 scripts/probe.py tracker --save /tmp/opencode/tracker-$(date -u +%F).json --no-card --ongoing
   ```

2. **Search for names the tracker does not carry.** Use [`docs/SEARCH.md`](docs/SEARCH.md). Work through at least four languages beyond English, plus GitHub code search and one non-GitHub forge. Never probe a host found through Shodan; that host belongs to someone else.

3. **List the models and apply the context gate.**

   ```sh
   python3 scripts/probe.py models https://api.example.com/v1 --min-context 200000
   ```

   The probe reads `context_length`, `context_window`, `context`, `max_input_tokens` and `max_context_tokens`, because provider APIs name the field differently.

4. **Verify real generation.**

   ```sh
   python3 scripts/probe.py gen https://api.example.com/v1 MODEL_ID
   ```

   `KEYLESS_GENERATION_OK` is the only passing verdict. `HTTP_200_UNCONFIRMED`, `AUTH_REQUIRED_OR_BLOCKED`, `PAYMENT_REQUIRED` and `RATE_LIMITED_OR_CAPACITY` are recorded in the ledger, never promoted.

5. **Read the quota from the provider's own page.** Record tokens per day, the reset time, concurrency and any card or phone requirement.

6. **Source a key if the gateway needs one.** Use [`docs/KEY-SOURCING.md`](docs/KEY-SOURCING.md): prefix search, provenance capture, read-only validation.

7. **Add the source.** Follow [`docs/ADD-A-PROVIDER.md`](docs/ADD-A-PROVIDER.md).

8. **Verify the plugin.**

   ```sh
   cd plugin && bun check --no-script
   opencode models --standalone | grep freemodels
   ```

9. **Write the result into the ledger.** A dead provider stays in `docs/PROVIDERS.md` with its last-verified date. Deleting the record destroys the evidence that the provider was tried.

## Verification

[`docs/VERIFICATION.md`](docs/VERIFICATION.md) holds the full set. The short form:

```sh
python3 scripts/probe.py gen https://api.cheaperinference.com/v1 beam-free --auth ci_live_…
# {"verdict": "KEYLESS_GENERATION_OK", ...}

opencode run --standalone --archived --model freemodels/beam 'Reply with exactly: OK'
# OK
```

A green `/models` call proves a catalogue. Only the second command proves a route.

## Design decisions that were not obvious

**No hardcoded fallback model lists.** A baked-in list goes stale in days and quietly serves models the provider retired. A cold start with no cache contributes no models from a discovered source. A stale cache is still served when the network fails, because a known-good model from yesterday beats an empty list today.

**Request repairs belong to the route that owns the quirk.** `adaptRequest` and `retryOn400` are declared by a source and passed through the candidate into the shared streamer. One provider's Beam bug never reaches another provider's request.

**The summary retry keeps the history.** CheapInference Beam rejects a long tool history with a generic 400. The first repair attempt was to drop the history; Beam then repeated work that was already done. The adapter now folds the history into one plain-text summary, keeps the system prompt and the latest user turn, and retries once.

**No total stream deadline.** A reasoning model that keeps emitting tokens may run for hours. The only deadline is 120 seconds of silence, because silence is the actual failure signal.

**`auto` uses quality, with a latency guard.** Models are ordered by the Artificial Analysis intelligence index. Unscored models rank after every scored model. Anything slower than 4 seconds to the first answer token ranks below everything that is not, so the first route never waits on a reasoning model.

**Output cap is a quarter of context.** Some catalogues publish an output cap equal to the whole context window. Sending that as `max_tokens` leaves no room for the prompt, so discovery clamps the cap to `min(published, context / 4)`.

## Status and caveats

- The plugin ran on the Surface Duo that produced this repository, against OpenCode 2.x. The code depends on `@opencode/plugin` and the AISDK hook surface of that generation.
- API keys are committed in plain text. The owner of this repository treats keys as public and sanctioned; every key here came from public code or a public signup. Treat them as shared, not secret.
- Quotas change without notice. `docs/PROVIDERS.md` carries a verified date for each row; trust the date, not the row.
- A model entry can disappear between refreshes when a gateway retires the model. The cache keeps the last good list for six hours.

## Licence

GNU General Public License v3.0. See [`LICENSE`](LICENSE).
