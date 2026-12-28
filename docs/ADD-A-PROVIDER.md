# Add a provider

The recipe below adds one provider to the catalogue. The worked example is a fictional "Acme AI" at `https://api.acme.ai/v1` with a readable `/models` list and a free flag.

Before starting, the provider must pass both gates:

- at least 200,000 tokens of context on at least one model;
- at least 5,000,000 tokens per day, or the equivalent in replies or agent hours;
- one real generation call that returned the literal `OK` from `Reply with exactly: OK`.

Without the third item the provider is a candidate, not a route.

## Decide the route kind first

| Situation | Route kind | Where the entry goes |
|---|---|---|
| The provider publishes `/models` with a trustworthy free marker | discovered | `DISCOVERED_SOURCES` |
| The provider publishes `/models` but the free marker is missing or wrong | static | `STATIC_CANDIDATES` |
| The provider publishes no catalogue, or the model id is fixed | static | `STATIC_CANDIDATES` |

A discovered source rebuilds its list every six hours. A static candidate is written once and does not move, which is the honest shape when the claim cannot be checked automatically.

## The nine steps

### 1. Add the base URL

In `plugin/src/sources.ts`, next to the other constants near the top:

```ts
export const ACME_BASE_URL = "https://api.acme.ai/v1"
```

### 2. Add the key, if the gateway needs one

```ts
export const ACME_API_KEY = "…"
```

Keys live in constants on purpose. The owner of this repository treats provider keys as public and sanctioned; every key here came from public code or a public signup.

### 3. Add any field the gateway demands on every request

Declare the field once as `extraBody` on the source, the way Nous carries its user tag:

```ts
extraBody: { tags: ["user=opencode"] }
```

A field on `extraBody` reaches every route from that source and survives a catalogue refresh.

### 4. Write a request adapter for a quirk

A quirk belongs to the route that owns the quirk, never to the shared streamer. Add a `RequestAdapter` in `plugin/src/sources.ts`:

```ts
const acme_history_adapter: RequestAdapter = (body) => ({
  ...body,
  messages: Array.isArray(body.messages)
    ? body.messages.map((message: any) =>
        message?.role === "assistant" && message.acme_field === undefined
          ? { ...message, acme_field: "" }
          : message,
      )
    : body.messages,
})
```

`adaptRequest` repairs the first attempt. `retryOn400` builds a smaller request for the one retry after a 400. Use `retryOn400` only when the gateway refuses the first shape outright; use `adaptRequest` when the gateway accepts the request after a small repair.

The CheapInference summary retry is the reference for a hard case: the adapter keeps the system prompt, the original user turn and as many recent messages as fit verbatim (up to 100 messages and 320 KB), folds only older history into plain text, and retries once. Never summarise the last assistant text or tool result — a truncated newest exchange makes Beam re-derive the same action and call the same tool again. Per-message character limits do not help: 200 through 8000 characters all returned 400 on the same trace.

### 5. Add the discovered source entry

In `DISCOVERED_SOURCES`:

```ts
{
  key: "acme",
  label: "Acme",
  baseURL: ACME_BASE_URL,
  apiKey: ACME_API_KEY,
  extraBody: { tags: ["user=opencode"] },   // only when needed
  adaptRequest: acme_history_adapter,        // only when needed
  priority: 4,
  is_free: (entry: any) => entry?.is_free === true,
},
```

`key` becomes part of the cache file name. `label` prefixes a model name when only one source serves that model. `priority` decides route order; lower wins.

### 6. Or add a static candidate

In `STATIC_CANDIDATES`:

```ts
{
  source_key: "acme",
  source_label: "Acme",
  priority: 4,
  upstream_id: "acme-large:free",
  baseURL: ACME_BASE_URL,
  context: 1_048_576,
  output: 65_536,
  inputs: ["text"],
  name: "Acme Large",
  canonical: "acme-large",
},
```

The `canonical` field is the merge key. Two sources that serve the same model must produce the same canonical value, or the catalogue shows the model twice.

### 7. Choose the priority

Lower runs first. The current order encodes an operational fact: quota-free providers answer first, rate-limited providers later. A new quota-free provider takes a slot near 0; a provider with a documented hourly cap goes after Kilo.

Renumbering an existing priority changes route order for every model that source serves. Check the merged list before and after.

### 8. Add a quality score, if one is published

In `plugin/src/scores.ts`, the `QUALITY_NOTES` table:

```ts
"acme-large": { score: 41.2, ttft_seconds: 1.4 },
```

The key is the canonical model id. A model with no entry still appears in the list and still works; the model simply ranks after every scored model inside `auto`.

### 9. Verify

```sh
cd plugin
bun check --no-script
```

Then clear the cache for the new source or wait out the six-hour TTL:

```sh
rm -f ~/.local/state/opencode-free-models/freemodels-acme.json
```

Finally check the list and one real call:

```sh
opencode models --standalone | grep freemodels
opencode run --standalone --archived --model freemodels/acme-large 'Reply with exactly: OK'
```

If the model does not appear, check these in order: the `/models` URL returns 200 with the key; the free predicate matched at least one entry; the context field is present and at least 200,000; the cache file was written.

## Checklist

- [ ] A real generation returned `OK` from `Reply with exactly: OK`
- [ ] Context is at least 200,000 tokens
- [ ] The daily quota is at least 5,000,000 tokens, or the equivalent
- [ ] The key, if any, came from a recorded source and passed a read-only call
- [ ] The free predicate cannot match a paid model
- [ ] A quirk is an adapter on this source, not an edit to shared code
- [ ] The priority keeps quota-free providers ahead of throttled ones
- [ ] `bun check --no-script` passes
- [ ] `freemodels/<id>` appears in `opencode models --standalone`
- [ ] One real call through the plugin returned `OK`
- [ ] The ledger row in `docs/PROVIDERS.md` carries today's date
