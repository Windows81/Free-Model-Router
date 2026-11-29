# Free-Model-Router

_Want every free model you can find, selectable by name inside OpenCode, with the dead ones already routed around?_

This repository is the working OpenCode plugin that does that, plus the cold-reproducible method that found and verified every endpoint behind the plugin.

**Initial setup takes about two minutes on a machine that already runs OpenCode 2.x with `bun`.** Why "initial"? The plugin paints three static routes from disk on the first start, then discovers the rest in the background within a few seconds.

There is no binary release. The deliverable is a plugin directory plus the procedure that keeps the plugin honest, so this README teaches the shape directly.

All the code is free-as-in-freedom software and is licensed under the GNU GPL v3.

## Install

You need:

- OpenCode 2.x (`opencode --version`)
- `bun` (`bun --version`), for the typecheck only
- a network connection for the first catalogue sweep

### 1. Get the repository

```sh
git clone --depth 1 https://github.com/Windows81/Free-Model-Router frm
```

### 2. Copy the plugin where OpenCode looks for it

```sh
mkdir -p ~/.config/opencode/plugins
cp -r frm/plugin ~/.config/opencode/plugins/free-model-catalog
```

If `XDG_CONFIG_HOME` is set on your machine, the plugins live under `$XDG_CONFIG_HOME/opencode/plugins` instead. That is the only path difference on GNU/Linux.

### 3. Register the plugin

Open `~/.config/opencode/opencode.json` and add the directory to the `plugins` array:

```json
{
  "plugins": [
    "/home/you/.config/opencode/plugins/free-model-catalog"
  ]
}
```

Use the absolute path. A relative path resolves against the wrong directory when OpenCode starts from anywhere else.

### 4. Restart OpenCode

The TUI loads plugins at start. A plugin edit needs a restart; `opencode run --standalone` reads the code on every call and does not.

### 5. Check that the models appear

```sh
opencode models --standalone | grep freemodels
```

You should see one `freemodels/auto` line plus one line per model:

```
freemodels/auto
freemodels/beam
freemodels/deepseek-v4.1-flash-1017
freemodels/ernie-5.5-flash-preview
freemodels/flint-v1.0
...
freemodels/vireonix-auto
```

Eighteen lines was the count at publication on 29 November 2026. The number moves as providers change, so read the shape, not the count.

If the list is empty, the plugin did not load. Check the `plugins` path first, then the startup log line `[free-model-catalog] primed with N models`.

## Verify that a model really answers

A catalogue is not a route. Send one tiny prompt through the router:

```sh
opencode run --standalone --archived --model freemodels/auto 'Reply with exactly: OK'
```

`OK` is a pass. A failure names the route and the status, for example `cheapinference:400 …`; read the label to learn which upstream refused and the number to learn why.

To check one named model instead of the ladder:

```sh
opencode run --standalone --archived --model freemodels/beam 'Reply with exactly: OK'
```

## What you get

- **One entry per model.** `freemodels/beam`, `freemodels/deepseek-v4.1-flash-1017`, `freemodels/hy4-flash`, and the rest of the discovered catalogue.
- **One router entry.** `freemodels/auto` walks the strongest measured model first, then degrades.
- **One route chain per model.** A model that two gateways serve appears once, with a quota-free gateway tried before a throttled one.
- **No fan-out.** The stream opens one upstream and moves to the next only after a failure.

## How the router works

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

Three rules shaped the whole design:

1. **A `/models` response is not proof of generation.** A provider earns a route only after a real call returned `OK`.
2. **200,000 tokens of context and 5,000,000 tokens per day**, or the equivalent in replies or agent hours. A request cap is not a token quota.
3. **Quota-free providers answer first.** CheapInference leads because fifty concurrent probes returned 200 with no rate-limit headers.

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

Every model id, context window, quirk and last-verified date sits in [`docs/PROVIDERS.md`](docs/PROVIDERS.md).

## Reproduce the collection

The same nine steps work on a fresh machine, months from now, with no memory of the session that built this:

1. **Pull the tracker and date the snapshot.**
   ```sh
   python3 scripts/probe.py tracker --save /tmp/tracker-$(date -u +%F).json --no-card --ongoing
   ```
2. **Search beyond the tracker.** [`docs/SEARCH.md`](docs/SEARCH.md) holds the surfaces and search phrases in twelve languages.
3. **Apply the context gate.**
   ```sh
   python3 scripts/probe.py models https://api.example.com/v1 --min-context 200000
   ```
4. **Prove generation.** `probe.py gen` is the only passing check.
5. **Read the quota from the provider's own page.**
6. **Source a key if the gateway wants one.** [`docs/KEY-SOURCING.md`](docs/KEY-SOURCING.md).
7. **Add the source.** [`docs/ADD-A-PROVIDER.md`](docs/ADD-A-PROVIDER.md) is the nine-step recipe with a worked example.
8. **Verify.** [`docs/VERIFICATION.md`](docs/VERIFICATION.md) lists the commands and the failure signatures.
9. **Write the row into the ledger.** A dead provider stays in `docs/PROVIDERS.md` with its date.

## What is in the repository

```
plugin/                 the working plugin, copied verbatim from the machine that runs it
  src/sources.ts        base URLs, API keys, request adapters, source definitions
  src/catalog.ts        discovery, the 200k gate, route selection
  src/merge.ts          canonicalisation, duplicate folding, route order
  src/scores.ts         Artificial Analysis scores and the TTFT ceiling
  shared/               cache, discovery and the streaming route chain
docs/                   API map, ledger, recipes, verification, search playbook
scripts/probe.py        the probe tool, standard library only
```

## Caveats

- The plugin targets OpenCode 2.x and the AISDK hook surface of that generation.
- API keys are committed in plain text. Every key came from public code or a public signup, and the owner treats them as shared, not secret.
- Quotas change without notice. Trust the verified date in the ledger, not the row.
- A cold start with no cache contributes nothing from a discovered source; a stale cache is still served when the network fails, because yesterday's known-good list beats an empty one.

## Licence

GNU General Public License v3. See [`LICENSE`](LICENSE).
