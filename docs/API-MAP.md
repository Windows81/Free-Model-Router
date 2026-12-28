# Free-Model-Catalog API Map

Cold-start reference for the OpenCode provider plugin `free-model-catalog` (provider id `freemodels`). It exposes individually selectable free LLMs plus an `auto` router. Each selectable model carries an ordered list of upstream routes; the streamer tries them one at a time and never fans out.

Read the files below before editing anything; this map is derived from them and must not drift from them.

**Path convention.** The absolute paths below name the machine that produced this map. In this repository the same files live under `plugin/`:

| Path in this document                                 | Path in this repository |
| ----------------------------------------------------- | ----------------------- |
| `/root/.config/opencode/plugins/free-model-catalog/…` | `plugin/…`              |
| `/root/.config/opencode/plugins/src/…`                | `plugin/src/…`          |

Line numbers refer to the files as copied into `plugin/`, which match the originals byte for byte at the time of publication.

## Overview

- Plugin entry: `/root/.config/opencode/plugins/free-model-catalog/index.ts`
- Shared code: `/root/.config/opencode/plugins/src/openai-stream-model.ts` and `/root/.config/opencode/plugins/src/free-catalog-discovery.ts`
- Plugin id: `opencode.provider.free-model-catalog`; SDK package: `@opencode/free-model-catalog`; SDK package marker used by the aisdk hook: `@opencode/free-model-catalog`
- Provider id constant: `freemodels` (`PROVIDER_ID` in `src/catalog.ts`)
- Auto model id: `auto` (`AUTO_MODEL_ID`); its routes are every active model's routes sorted by `compare_by_preference` from `src/scores.ts`
- Context gate for discovery: `CONTEXT_GATE = 200_000` tokens (`src/catalog.ts`)
- Discovery TTL: 6 hours (`ttl_hours: 6` in `discovery_config`)
- Cache directory: `~/.local/state/opencode-free-models/` (one JSON file per provider id)
- Keys are stored as plain constants in `src/sources.ts`; the user permits this
- No baked-in fallback model lists: a cold start with no cache contributes zero discovered models; a stale cache is still served when the network fails
- No `fallback` field exists anywhere in `SourceDefinition`, `Candidate`, or `UpstreamRoute`; the concept was removed

## Files

| Path                             | Role                                                                                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                       | Plugin setup: `prime_catalog()` from disk, provider transform with `build_model_infos`, aisdk hook wiring `CatalogModel`, background `refresh_catalog()` then `ctx.provider.reload()` |
| `src/client.ts`                  | `CatalogModel = create_openai_stream_model({ provider: "freemodels", error_prefix: "Free model catalog", routes_for_model })`                                                         |
| `src/sources.ts`                 | Base URLs, API keys, `SourceDefinition` type, `DISCOVERED_SOURCES`, `STATIC_CANDIDATES`, request adapters                                                                             |
| `src/catalog.ts`                 | Orchestration: `candidate_for`, `discovery_config`, `prime_catalog`, `refresh_catalog`, `routes_for_model`, constants                                                                 |
| `src/merge.ts`                   | `Candidate`, `ExposedModel`, canonicalisation, `merge_candidates`                                                                                                                     |
| `src/scores.ts`                  | `QualityNote`, `QUALITY_NOTES`, `compare_by_preference`, `TTFT_CEILING_SECONDS = 4`                                                                                                   |
| `src/free-catalog-discovery.ts`  | Disk cache + network discovery; `read_cached_models`, `discover_free_models`                                                                                                          |
| `src/openai-stream-model.ts`     | Shared OpenAI-compatible streamer factory                                                                                                                                             |
| `package.json` / `tsconfig.json` | Bun module, `bun check --no-script` typecheck                                                                                                                                         |

## Provider shape

### SourceDefinition (`src/sources.ts`)

```ts
export type SourceDefinition = {
	readonly key: string;
	readonly label: string;
	readonly baseURL: string;
	readonly apiKey?: string;
	readonly extraBody?: Readonly<Record<string, unknown>>;
	readonly adaptRequest?: RequestAdapter;
	readonly retryOn400?: RequestAdapter;
	readonly is_free: (entry: any) => boolean;
	readonly priority: number;
};
```

| Field           | Meaning                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `key`           | Source id. Used as cache provider id suffix (`${PROVIDER_ID}-${key}`) and as route `label`                                     |
| `label`         | Display prefix. `merge.ts` uses it in `label_with_source` when a model is served by only one upstream                          |
| `baseURL`       | Origin plus `/v1` with no trailing `/models`. Discovery appends `/models`; the streamer appends `/chat/completions`            |
| `apiKey?`       | Optional. When present it is sent as `Authorization: Bearer <key>`; when absent the route is keyless                           |
| `extraBody?`    | Gateway-required fields merged into every chat request body (example: Nous `tags: ["user=opencode"]`)                          |
| `adaptRequest?` | Route-specific request repair applied to the body before send. Owned by the source, not shared code                            |
| `retryOn400?`   | A smaller request to try once when the gateway rejects the first one with HTTP 400                                             |
| `is_free`       | Predicate over a `/models` entry. Decides which entries survive discovery                                                      |
| `priority`      | Lower wins when the same model is served by several upstreams. Discovered sources currently use 0-3; static candidates use 4-6 |

There is no `fallback` field. Hardcoded fallback model lists were removed; a cold start with no cache contributes no models from a discovered source.

### Candidate (`src/merge.ts`)

One upstream's claim on a model, produced by `candidate_for` in `src/catalog.ts` from a `SourceDefinition` plus a `DiscoveredModel`, or written by hand in `STATIC_CANDIDATES`.

```ts
export type Candidate = {
	readonly source_key: string;
	readonly source_label: string;
	readonly priority: number;
	readonly upstream_id: string;
	readonly baseURL: string;
	readonly apiKey?: string;
	readonly extraBody?: Readonly<Record<string, unknown>>;
	readonly adaptRequest?: RequestAdapter;
	readonly retryOn400?: RequestAdapter;
	readonly context: number;
	readonly output: number;
	readonly inputs: readonly string[];
	readonly name: string;
	readonly canonical: string;
};
```

### ExposedModel (`src/merge.ts`)

One selectable model, with every upstream that serves it tried in priority order.

```ts
export type ExposedModel = {
	readonly id: string;
	readonly label: string;
	readonly context: number;
	readonly output: number;
	readonly inputs: readonly string[];
	readonly routes: readonly UpstreamRoute[];
};
```

### UpstreamRoute (`src/openai-stream-model.ts`)

```ts
export type UpstreamRoute = {
	readonly label: string;
	readonly baseURL: string;
	readonly modelID: string;
	readonly apiKey?: string;
	readonly maxOutputTokens: number;
	readonly extraBody?: Readonly<Record<string, unknown>>;
	readonly adaptRequest?: RequestAdapter;
	readonly retryOn400?: RequestAdapter;
};
```

### RequestAdapter (`src/openai-stream-model.ts`)

```ts
export type RequestAdapter = (body: Record<string, any>) => Record<string, any>;
```

### DiscoveredModel (`src/free-catalog-discovery.ts`)

```ts
export type DiscoveredModel = {
	readonly id: string;
	readonly context: number;
	readonly output: number;
	readonly inputs: readonly string[];
};
```

## Discovery (`src/free-catalog-discovery.ts`)

### DiscoveryConfig

```ts
export type DiscoveryConfig = {
	readonly provider_id: string;
	readonly models_url: string;
	readonly headers: Record<string, string>;
	readonly is_free: (entry: any) => boolean;
	readonly min_context: number;
	readonly ttl_hours?: number;
};
```

`discovery_config(source)` in `src/catalog.ts` builds this from a `SourceDefinition`: `provider_id = ${PROVIDER_ID}-${source.key}`, `models_url = ${source.baseURL}/models`, `headers` with `Authorization: Bearer <apiKey>` when present plus `User-Agent: Mozilla/5.0`, `is_free = source.is_free`, `min_context = CONTEXT_GATE`, `ttl_hours = 6`.

### Flow

- `read_cached_models(config)` — instant, disk only. Returns `{ models, source: "cache" | "empty", fetched_at }`. Normalises output. Used by `prime_catalog` at startup so no upstream can delay registration.
- `discover_free_models(config)` — TTL-aware:
  1. Read cache. If fresh (same `min_context` and age under TTL) return cache.
  2. Otherwise `fetch_models`. On success write cache atomically and return network result.
  3. On failure return stale cache if present, else empty. No baked-in list.
- `fetch_models(config)` — `GET models_url` with 15 s timeout; parse payload via `read_entries` (array, `data`, or `models`); keep entries where `is_free(entry)`; `to_discovered`; dedupe by id; throw if none; sort by context desc; write cache.

### to_discovered rules

- id from `entry.id` or `entry.model`, trimmed; empty id rejected.
- context from `context_length`, `context_window`, `context`, `max_input_tokens`, `max_context_tokens`, `top_provider.context_length`, `limits.context`; must be >= `min_context` else rejected.
- output from `max_output_tokens`, `max_output`, `max_completion_tokens`, `top_provider.max_completion_tokens`, `limits.output`; falls back to `min(context, 65536)`; then clamped to `min(published, floor(context / 4))` because some catalogues publish an output cap equal to the whole context.
- inputs from `architecture.input_modalities` filtered to `text`/`image`, else `capabilities.vision === true` -> `["text","image"]`, else `["text"]`.

### Cache

- Path: `~/.local/state/opencode-free-models/${provider_id}.json`
- Contents: `{ fetched_at, min_context, models }`
- Atomic write: staging file `${target}.${pid}.tmp` then `rename`.
- Freshness: `min_context` must match (a cache written under a different gate is not reusable) and `Date.now() - fetched_ms < ttl_hours * 3_600_000`.
- `normalize_output` (applied on every read): clamps `output` to `min(output, floor(context / 4))` and defaults empty `inputs` to `["text"]`.

### Catalog orchestration (`src/catalog.ts`)

- `candidate_for(source, model)` maps a `DiscoveredModel` to a `Candidate`, copying `adaptRequest`, `retryOn400`, `extraBody`, `apiKey`, `priority` from the source and computing `canonical = canonical_key(model.id)` and `name = name_for(model.id, canonical)`.
- `prime_catalog()` reads cache for every discovered source in parallel, maps to candidates, and sets `active_models = merge_candidates([...candidates, ...STATIC_CANDIDATES])`.
- `refresh_catalog()` runs `discover_free_models` for every discovered source in parallel, maps to candidates, merges with static candidates, sets `active_models`, returns `CatalogSweep[]` with `source`, `origin`, `fetched_at`, `count`.
- `routes_for_model(model_id)`:
  - `auto` -> all active models sorted by `compare_by_preference`, flat-mapped to their routes.
  - otherwise -> the matching model's routes, or all routes if not found.

## Merge (`src/merge.ts`)

### Canonicalisation

- `model_tail(upstream_id)` strips `:free`, takes the part after the last `/`.
- `slug(id)` lowercases, strips `:free`, replaces non-alphanumerics with `-`, collapses repeats, trims.
- `canonical_key(upstream_id)` = `slug(model_tail(...).replace(/-free$/i, ""))`, then `CANONICAL_ALIASES` lookup. Alias map: `nemotron-3-ultra-550b` -> `nemotron-3-ultra-550b-a55b`.
- `is_router_id(canonical)` true when canonical is `"free"` or `"auto"`.
- `name_for(upstream_id, canonical)` = `prettify` of `upstream_id` if router else `model_tail(upstream_id)`.
- `prettify` strips `:free`, splits on `-_/`, capitalises each word, joins with space.

### merge_candidates

1. Group candidates by `canonical`.
2. For each group sort by `priority` ascending; `primary = ordered[0]`.
3. `id` = `slug(primary.upstream_id)` if router else `canonical`.
4. `label` = `PREFERRED_NAMES[canonical]` if present, else `primary.name` if merged (group length > 1) else `label_with_source(primary)`. `label_with_source` prefixes the source label unless the name already starts with it.
5. `context` = max over group; `output` = min over group; `inputs` = union.
6. `routes` = group in priority order, each mapped to `UpstreamRoute` with `label = source_key`, `modelID = upstream_id`, `maxOutputTokens = output`, plus `baseURL`, `apiKey`, `extraBody`, `adaptRequest`, `retryOn400`.
7. Sort result by context desc then label asc.

`PREFERRED_NAMES`: `nemotron-3-ultra-550b-a55b` -> `Nemotron 3 Ultra 550B`.

### Scores (`src/scores.ts`)

- `QUALITY_NOTES: Record<string, QualityNote>` keyed by exposed model id, with `score` (Artificial Analysis intelligence index) and `ttft_seconds`.
- `TTFT_CEILING_SECONDS = 4`. A model slower than the ceiling ranks below every model that is not.
- `compare_by_preference(left, right)`:
  - Both unscored or one scored: scored first; if both unscored, higher context then label asc.
  - Slow flag differs: non-slow first.
  - Otherwise higher score first, then lower TTFT.
- Only scored models are listed; unlisted models rank below all scored ones.

## Streamer (`src/openai-stream-model.ts`)

### Factory

`create_openai_stream_model(config)` returns a class implementing `LanguageModelV3` with `specificationVersion = "v3"`, `provider = config.provider`, `supportedUrls = {}`. Config: `{ provider, error_prefix, routes_for_model }`.

### openai_messages

Converts `LanguageModelV3Prompt` to OpenAI messages:

- system -> `{ role: "system", content }`.
- tool -> one `{ role: "tool", tool_call_id, content }` per part, content from `tool_output_to_string`.
- user/assistant content parts:
  - text -> appended to `text`, and `{ type: "text", text }` to `content_parts`.
  - reasoning (assistant) -> accumulated into `reasoning`.
  - image -> `{ type: "image_url", image_url: { url } }`.
  - file with image media type -> mapped to `image_url` (data URL, http(s) URL, raw base64 gets media-type prefix, `Uint8Array` base64-encoded).
  - assistant tool-call -> `{ id, type: "function", function: { name, arguments } }` with arguments serialised.
- assistant output: `{ role: "assistant", content: tool_calls.length ? (text || null) : text }`, plus `reasoning_content` if reasoning, plus `tool_calls`.
- user output: `{ role: "user", content: has_media ? content_parts : text }`.

### open_upstream_stream

- Headers: `Content-Type: application/json`, `User-Agent: Mozilla/5.0`, plus `Authorization: Bearer <apiKey>` when present.
- `AbortController` with a 120 s stall timer (`STREAM_STALL_MS = 120_000`). The outer `signal` is forwarded.
- `perform_request(body)` POSTs `${baseURL}/chat/completions` with `...body`, `...extraBody`, `max_tokens` clamped to `[1, route.maxOutputTokens]`, `model = modelID`, `stream: true`.
- First attempt uses `adaptRequest(body)` if defined. On HTTP 400 with `retryOn400`, retries once with `retryOn400(outbound_body)`.
- Non-OK or empty body throws `${label}:${status} ...` / `${label}: empty response body`. Caller records failure and moves on.
- Returns `{ response, on_chunk: arm_stall, dispose }`.

### sse_chunks

Async generator reading the response body, decoding SSE, parsing `data:` lines as JSON, skipping `[DONE]` and malformed lines, calling `guard.on_chunk()` per chunk to reset the stall timer.

### doStream

- Builds `request_body`: `messages`, `max_tokens` (default 8192), `temperature`, `top_p`, and `tools` when provided.
- Gets `upstream_routes = config.routes_for_model(this.modelId)`.
- Opens a `ReadableStream`. For each route:
  - Open stream; on failure record and continue.
  - Consume chunks, emitting `reasoning-start/delta/end`, `text-start/delta/end`, tool calls, and a final `finish` with usage and `providerMetadata[provider] = { upstream, model }`.
  - Midstream error before any emission records failure and continues; after emission it stops.
  - On success sets `finished_a_route = true` and breaks.
- If no route succeeded, `controller.error(...)` with `catalog exhausted: ...`.
- Optional trace: when `FREE_MODELS_TRACE_PROMPT` is set, appends one JSONL line per request with prompt part shapes.

### doGenerate

Collects the stream into a `LanguageModelV3GenerateResult` (text, reasoning, tool calls, finish reason, usage).

### Stall and deadlines

- 120 s of silence aborts a route. Any emitted chunk resets the timer, so a reasoning model that keeps producing tokens can run for hours.
- There is no hard total request deadline and no 180 s timeout. BlockRun's own 500 s free-stream deadline applies only if the gateway enforces it.

## Adding a provider end-to-end

1. In `src/sources.ts` add `export const NEW_BASE_URL = "https://..."` and, if keyed, `export const NEW_API_KEY = "..."`.
2. If the gateway requires body fields on every request, set `extraBody` on the source.
3. If the gateway has a request quirk, write a `RequestAdapter` in `src/sources.ts` (source-owned, not shared) and assign it to `adaptRequest`. If a 400 needs a retry repair, assign `retryOn400`.
4. Write `is_free` to match that gateway's `/models` shape (examples: `entry?.is_free === true`, `entry?.billing_mode === "free"`, `/:free$/i.test(entry?.id)`).
5. Add a `SourceDefinition` to `DISCOVERED_SOURCES` with a `priority` that does not collide with an existing one (discovered sources currently 0-3). For a route with no readable free catalogue, add a hand-written `Candidate` to `STATIC_CANDIDATES` with `source_key`, `source_label`, `priority`, `upstream_id`, `baseURL`, `context`, `output`, `inputs`, `name`, `canonical`, and optional `apiKey`/`extraBody`/`adaptRequest`/`retryOn400`.
6. If the model should influence `auto` ordering, add a `QualityNote` to `QUALITY_NOTES` in `src/scores.ts` keyed by the exposed model id (the canonical id), with `score` and `ttft_seconds`.
7. New discovered source gets cache provider id `freemodels-<key>`; the first run returns no models until the network fetch succeeds. Existing caches under other ids are untouched.
8. Update the baseline table and notes in `/root/.config/opencode/skills/free-llm-discovery/SKILL.md`.
9. Typecheck: `cd /root/.config/opencode/plugins/free-model-catalog && bun check --no-script`.
10. Verify: `opencode models --standalone | grep freemodels`, then `opencode run --standalone --archived --model freemodels/<id> 'Reply with exactly: OK'`.

Import `RequestAdapter` from `../../src/openai-stream-model.js` and `Candidate` from `./merge.js` when needed, as `src/sources.ts` already does.

## Verification checklist

- `bun check --no-script` passes in the plugin directory.
- `prime_catalog()` returns from disk without network; `refresh_catalog()` populates models.
- Cache file exists at `~/.local/state/opencode-free-models/freemodels-<key>.json` after a refresh.
- `routes_for_model("auto")` returns routes sorted by `compare_by_preference`.
- A selected model's routes are in priority order.
- Real generation returns `KEYLESS_GENERATION_OK`-equivalent (a reply containing `OK`).
- No fallback model list was added and no `fallback` field was introduced.
- `FREE_MODELS_TRACE_PROMPT` trace confirms attachments reached the stream builder when relevant.
- Report which route answered via `providerMetadata`.
