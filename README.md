# Free-Model-Router

_Want every free model you can find in one list inside OpenCode, with the dead routes already behind the live ones?_

Free-Model-Router is an OpenCode plugin that collects free, verified language-model endpoints into one provider called `freemodels`. Every model is selectable by name, and a model served by several gateways is tried against the fastest quota-free gateway first.

**Initial setup takes about two minutes if you already run OpenCode 2.x.** Why "initial"? The plugin paints three routes from disk on the first start, then discovers the rest in the background. The full list appears within a few seconds on a working connection.

There is no executable release. The deliverable is a plugin directory plus the procedure that keeps the plugin honest, so this README has to teach the shape directly.

All the code is free-as-in-freedom software and is licensed under the GNU GPL v3.

## Hard Rule: No Paid Models

**Never use paid models for testing or verification. Only free-tier ($0) models may be chat-probed.** Paid model calls drain balance and are forbidden. Test with confirmed free models only. If a key only works on paid models, mark it unverified and do not probe.

_This README is optimised for viewing on [GitHub](https://github.com/Windows81/Free-Model-Router)._

## Installation

You need `git`, OpenCode 2.x, and `bun`:

```
opencode --version
bun --version
```

### Quick install

```
git clone --depth 1 https://github.com/Windows81/Free-Model-Router frm
mkdir -p ~/.config/opencode/plugins
cp -r frm/plugin ~/.config/opencode/plugins/free-model-catalog
```

Open `~/.config/opencode/opencode.json` and add the folder to the `plugins` array:

```json
{
	"plugins": ["/home/you/.config/opencode/plugins/free-model-catalog"]
}
```

Use the absolute path. Restart OpenCode. The TUI reads plugins once at start.

### Verify

```
opencode models --standalone | grep freemodels
```

A cold start shows four lines first (three hand-written routes). After the background sweep, the full catalogue appears. If the list stays at zero lines, check the absolute path in `opencode.json` first, then the startup line `[free-model-catalog] primed with 3 models`.

### Recommended model

As of 20 December 2026, we recommend **Beam Contributor** for unlimited AI. It offers the best balance of speed, context window, and reliability among all free providers tested. Pin it with:

```
opencode run --standalone --archived --model freemodels/beam 'Reply with exactly: OK'
```

## Usage

Send one tiny prompt through the automatic ladder:

```
opencode run --standalone --archived --model freemodels/auto 'Reply with exactly: OK'
```

`OK` is a pass.

To pin one model instead of the ladder:

```
opencode run --standalone --archived --model freemodels/beam 'Reply with exactly: OK'
```

A failure tells you which gateway refused and how:

```
cheapinference:400 {"error":{"type":"invalid_request_error","code":"request_rejected",...}}
```

The label before the colon is the route that failed. The number after it is the HTTP status. The same request tries the next route only when nothing was emitted yet, so a failure at the very start of a stream is cheap and a failure in the middle ends the turn.

## What you get

- `freemodels/auto`, a quality ladder that starts with the strongest measured model.
- One entry per model, such as `freemodels/beam` or `freemodels/hy4-flash`.
- One ordered route chain per model, so Beam goes to CheapInference before Kilo.
- No parallel calls. One upstream is opened, the response is consumed, and the next route is tried only after a failure.

## How the routes are chosen

Run `bun run resolve-model.mjs "<model name>"` from `plugin/` to see the provider resolution order for a specific model, exactly as the router computes it: the merged provider chain in priority order, then the health-adjusted order the router actually tries. Example: `bun run resolve-model.mjs "deepseek v4 flash"`. Add `--refresh` to hit upstream model lists instead of the cache.

```mermaid
flowchart TD
    A["OpenCode<br/>freemodels/beam or freemodels/auto"] --> B{"Which entry?"}
    B -->|"auto"| C["compare_by_preference()<br/>AA score descending<br/>unscored after scored<br/>TTFT over 4 s demoted"]
    B -->|"a named model"| D["routes_for_model(model_id)"]
    C --> D
    D --> E["ordered route chain<br/>beam: cheapinference first, kilo second"]
    E --> F["open_upstream_stream()"]
    F --> G["adaptRequest(body)<br/>the route owns its repair"]
    G --> H["POST baseURL + /chat/completions"]
    H -->|"HTTP 400"| I["retryOn400(body)<br/>retry once"]
    I --> H
    H -->|"a token arrives"| J["stream to OpenCode"]
    H -->|"120 s of silence, or failure<br/>before the first token"| K["next route"]
    K --> E
```

Three facts keep the list honest:

- A provider earns a place only after a real generation returned `OK`. A `/models` response alone is not proof.
- A provider qualifies only with at least 200,000 tokens of context and at least 5,000,000 tokens per day, or the equivalent in replies or agent hours.
- Quota-free providers come first. CheapInference leads because fifty concurrent probes returned 200 with no rate-limit headers.

## The providers

| Priority | Provider       | Access  | Quota                                                   |
| -------- | -------------- | ------- | ------------------------------------------------------- |
| 0        | CheapInference | key     | no per-minute throttle observed in 50 concurrent probes |
| 1        | BlockRun       | keyless | 300 requests/hour/IP                                    |
| 2        | Kilo           | keyless | 200 requests/hour/IP                                    |
| 3        | Nous           | key     | 400 requests/min, 2M tokens/min                         |
| 4        | One AI         | key     | static route                                            |
| 5        | OVH Kepler     | keyless | ~2 requests/min/IP/model                                |
| 6        | Vireonix       | keyless | 20M input + 200K output/hour/IP                         |

Model ids, context windows, gateway quirks and the last-verified date for each row live in [`docs/PROVIDERS.md`](docs/PROVIDERS.md).

## Reproducing the collection

The same nine steps work on a fresh machine, months from now, with no memory of the session that built this:

1. **Pull the tracker and date the snapshot.**
   ```
   python3 scripts/probe.py tracker --save /tmp/tracker-$(date -u +%F).json --no-card --ongoing
   ```
2. **Search beyond the tracker.** [`docs/SEARCH.md`](docs/SEARCH.md) holds the discovery surfaces and search phrases in twelve languages.
3. **Apply the context gate.**
   ```
   python3 scripts/probe.py models https://api.example.com/v1 --min-context 200000
   ```
4. **Prove generation.** `probe.py gen` is the only passing check; the body has to contain `OK`.
5. **Read the quota from the provider's own page**, not from the tracker.
6. **Source a key if the gateway wants one.** [`docs/KEY-SOURCING.md`](docs/KEY-SOURCING.md).
7. **Add the source.** [`docs/ADD-A-PROVIDER.md`](docs/ADD-A-PROVIDER.md) is the nine-step recipe with a worked example.
8. **Verify.** [`docs/VERIFICATION.md`](docs/VERIFICATION.md) lists the commands and the failure signatures.
9. **Write the row into the ledger.** A dead provider stays in `docs/PROVIDERS.md` with its date.

## Doing it by hand

`probe.py` needs nothing beyond the Python standard library:

```
python3 scripts/probe.py gen https://api.cheaperinference.com/v1 beam-free \
  --auth ci_live_f2699e54ac59895398e90ff231f9f9cb2541c1829b73567c
```

The verdict is one of `KEYLESS_GENERATION_OK`, `HTTP_200_UNCONFIRMED`, `AUTH_REQUIRED_OR_BLOCKED`, `PAYMENT_REQUIRED`, `RATE_LIMITED_OR_CAPACITY` or `NETWORK_ERROR`. Only the first is a pass. The full table is in [`docs/VERIFICATION.md`](docs/VERIFICATION.md).

## What is in the repository

```
plugin/                 the plugin, copied verbatim from the machine that runs it
  src/sources.ts        base URLs, API keys, request adapters, source definitions
  src/catalog.ts        discovery, the 200k gate, route selection
  src/merge.ts          canonicalisation, duplicate folding, route order
  src/scores.ts         Artificial Analysis scores and the TTFT ceiling
  src/               cache, discovery and the streaming route chain
docs/                   API map, ledger, recipes, verification, search playbook
scripts/probe.py        the probe tool, standard library only
```

## Development timeline

The plugin went from a single provider to 25+ in about two weeks. Milestones are measured from the first commit that added JavaScript sources.

| Date        | Milestone                                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 8 Dec 2026  | First JS source: Api.airforce keys behind a strict zero-price gate                                                                                |
| 12 Dec 2026 | Kilo API key added; API keys moved into `keys.json`; sources converted to plain JavaScript                                                        |
| 13 Dec 2026 | Myrikko, GrexLabs, Kitani and xKiro added as discovered free providers                                                                            |
| 14 Dec 2026 | Thinking variants exposed for CheapInference Beam                                                                                                 |
| 15 Dec 2026 | CheapInference thinking variants (low/medium/high/max) re-added                                                                                   |
| 16 Dec 2026 | Bansos provider added; xKiro key refreshed                                                                                                        |
| 17 Dec 2026 | Fraunhofer Ollama added (6 models, up to 524K context)                                                                                            |
| 20 Dec 2026 | Full conversion to plain JS; GitCode, Mistral, OpenGateway and NextRouter added                                                                   |
| 21 Dec 2026 | Major expansion: CrowLLM, LLMTR, Agnes AI, FreeInference, Mixlayer, SenseNova, LLM7, Cohere, NaraRouter, OpenPaths added; no-quota hunt completed |

All dates are commit timestamps in UTC. The project is still active; new providers are added as they are verified.

## Caveats

The plugin targets OpenCode 2.x and the AISDK hook surface of that generation. A different generation may need a different registration shape.

API keys are committed in plain text. Every key came from public code or a public signup, and the owner treats them as shared rather than secret.

Quotas change without notice. Trust the verified date in the ledger, not the row.

A cold start with no cache contributes nothing from a discovered source. A stale cache is still served when the network fails, because yesterday's known-good list beats an empty one.

## Licence

GNU General Public License v3. See [`LICENSE`](LICENSE).
