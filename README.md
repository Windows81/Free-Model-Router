# Free-Model-Router

_Want every free model you can find in one list inside OpenCode, with the dead routes already behind the live ones?_

Free-Model-Router is an OpenCode plugin that collects free, verified language-model endpoints into one provider called `freemodels`. Every model is selectable by name, and a model served by several gateways is tried against the fastest quota-free gateway first.

**Initial setup takes about two minutes if you already run OpenCode 2.x.** Why "initial"? The plugin paints three routes from disk on the first start, then discovers the rest in the background. The full list appears within a few seconds on a working connection.

There is no executable release. The deliverable is a plugin directory plus the procedure that keeps the plugin honest, so this README has to teach the shape directly.

All the code is free-as-in-freedom software and is licensed under the GNU GPL v3.

_This README is optimised for viewing on [GitHub](https://github.com/Windows81/Free-Model-Router)._

## Installation

You need `git`, OpenCode 2.x, and `bun`:

```
opencode --version
bun --version
```

### 1. Download

```
git clone --depth 1 https://github.com/Windows81/Free-Model-Router frm
```

### 2. Put the plugin where OpenCode reads plugins

```
mkdir -p ~/.config/opencode/plugins
cp -r frm/plugin ~/.config/opencode/plugins/free-model-catalog
```

If `XDG_CONFIG_HOME` is set, the directory is `$XDG_CONFIG_HOME/opencode/plugins`. That is the only path difference on GNU/Linux. On Windows the same folder sits under `%USERPROFILE%\.config\opencode\plugins`.

The copied folder should look like this:

```
~/.config/opencode/plugins/free-model-catalog/
├── index.ts
├── package.json
├── src/
│   ├── catalog.ts
│   ├── client.ts
│   ├── merge.ts
│   ├── scores.ts
│   └── sources.ts
└── shared/
    ├── free-catalog-discovery.ts
    └── openai-stream-model.ts
```

### 3. Register the plugin

Open `~/.config/opencode/opencode.json` and add the folder to the `plugins` array:

```json
{
  "plugins": [
    "/home/you/.config/opencode/plugins/free-model-catalog"
  ]
}
```

Use the absolute path. A relative path resolves against whatever directory OpenCode happened to start in.

### 4. Restart OpenCode

The TUI reads plugins once at start.

`opencode run --standalone` reads the plugin code on every call and does not need the restart, which makes the next step quick even before you reopen the TUI.

### 5. Check that the models appear

```
opencode models --standalone | grep freemodels
```

A cold machine shows four lines at first, because only the three hand-written routes are on disk:

```
freemodels/auto
freemodels/deepseek-v4.1-flash-1017
freemodels/nemotron-3-ultra-550b-a55b
freemodels/vireonix-auto
```

After the background sweep finishes, the same command prints the discovered catalogue:

```
freemodels/auto
freemodels/beam
freemodels/deepseek-v4.1-flash-1017
freemodels/ernie-5.5-flash-preview
freemodels/flint-v1.0
freemodels/glyph-cluster
freemodels/hy4-flash
freemodels/kilo-auto-free
freemodels/lfm-3-1.7b
freemodels/minimax-m3.1-flash
freemodels/nemotron-3-nano-omni-30b-a3b-reasoning
freemodels/nemotron-3-ultra-550b-a55b
freemodels/nemotron-3.5-lightning
freemodels/nemotron-3.5-super-vl
freemodels/particle-1
freemodels/solar-mini4
freemodels/step-3.7-flash
freemodels/vireonix-auto
```

Eighteen lines was the count on 29 November 2026. The number moves as providers change, so read the shape, not the count.

If the list stays at zero lines, the plugin did not load. Check the absolute path in `opencode.json` first, then the startup line `[free-model-catalog] primed with 3 models`.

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

Three facts keep the list honest:

- A provider earns a place only after a real generation returned `OK`. A `/models` response alone is not proof.
- A provider qualifies only with at least 200,000 tokens of context and at least 5,000,000 tokens per day, or the equivalent in replies or agent hours.
- Quota-free providers come first. CheapInference leads because fifty concurrent probes returned 200 with no rate-limit headers.

## The providers

| Priority | Provider | Access | Quota |
|---|---|---|---|
| 0 | CheapInference | key | no per-minute throttle observed in 50 concurrent probes |
| 1 | BlockRun | keyless | 300 requests/hour/IP |
| 2 | Kilo | keyless | 200 requests/hour/IP |
| 3 | Nous | key | 400 requests/min, 2M tokens/min |
| 4 | One AI | key | static route |
| 5 | OVH Kepler | keyless | ~2 requests/min/IP/model |
| 6 | Vireonix | keyless | 20M input + 200K output/hour/IP |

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
  shared/               cache, discovery and the streaming route chain
docs/                   API map, ledger, recipes, verification, search playbook
scripts/probe.py        the probe tool, standard library only
```

## Caveats

The plugin targets OpenCode 2.x and the AISDK hook surface of that generation. A different generation may need a different registration shape.

API keys are committed in plain text. Every key came from public code or a public signup, and the owner treats them as shared rather than secret.

Quotas change without notice. Trust the verified date in the ledger, not the row.

A cold start with no cache contributes nothing from a discovered source. A stale cache is still served when the network fails, because yesterday's known-good list beats an empty one.

## Licence

GNU General Public License v3. See [`LICENSE`](LICENSE).
