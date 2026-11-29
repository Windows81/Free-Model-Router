# Verification

A route is proven by three separate facts. Each fact needs its own check, and a pass on one says nothing about the others.

| Fact | Check | Pass signal |
|---|---|---|
| The catalogue lists the model | `GET {baseURL}/models` | the model id appears, with a context of at least 200,000 |
| The endpoint generates | `probe.py gen` | body contains the literal `OK` from `Reply with exactly: OK` |
| The plugin routes to the endpoint | one call through `freemodels/<id>` | the reply arrives, and the plugin log names the source |

## Probe verdicts

`scripts/probe.py gen` prints one JSON object and exits 0 only on the passing verdict.

| Verdict | Meaning | Action |
|---|---|---|
| `KEYLESS_GENERATION_OK` | 200 and the body contains `OK` | promote to the ledger |
| `HTTP_200_UNCONFIRMED` | 200, but the body did not carry `OK` | read the body; a model may have answered in another form, but do not promote on this alone |
| `AUTH_REQUIRED_OR_BLOCKED` | 401 or 403 | source a key, or drop the provider |
| `PAYMENT_REQUIRED` | 402 | drop the provider; a card does not belong in a free list |
| `RATE_LIMITED_OR_CAPACITY` | 429 | record, wait, retry once; a persistent 429 means the free pool is spent |
| `NETWORK_ERROR` | the connection failed | check DNS and the host before reading anything into the failure |

The probe prints read-only rate-limit headers (`x-ratelimit-*`, `x-quota-*`) when the gateway sends them. A missing header is not proof of no limit. Fifty concurrent probes against CheapInference returned 200 with no rate-limit headers, which is the evidence behind its priority 0; one quiet hour on another gateway proves nothing.

## One model, end to end

```sh
python3 scripts/probe.py models https://api.cheaperinference.com/v1 --min-context 200000
python3 scripts/probe.py gen https://api.cheaperinference.com/v1 beam-free \
  --auth ci_live_f2699e54ac59895398e90ff231f9f9cb2541c1829b73567c
```

Expected:

```
== https://api.cheaperinference.com/v1 HTTP=200 ==
models=564 >= 200000: 4
    1048576 beam-free
    ...

{"at": "2026-11-29T…", "base": "…", "model": "beam-free", "http": 200,
 "verdict": "KEYLESS_GENERATION_OK", "excerpt": "OK", "headers": {}}
```

## The keyless check

Run `gen` with no `--auth` first. A keyless pass is stronger evidence than a keyed pass, because the route works for anyone.

```sh
python3 scripts/probe.py gen https://api.kilo.ai/api/gateway/v1 reflection/beam-free
```

A 401 here means the provider needs the key that the keyed probe would use. Record the fact; the route in the plugin is keyless only when the provider really is keyless.

## Plugin checks

```sh
cd plugin
bun check --no-script
```

A typecheck failure means the edit does not compile. Fix the edit; do not loosen `strict`.

```sh
opencode models --standalone | grep freemodels
```

Expected shape: one `freemodels/auto` line plus one line per model. Eighteen entries was the count on 29 November 2026.

```sh
opencode run --standalone --archived --model freemodels/beam 'Reply with exactly: OK'
```

Expected: `OK`. A failure message carries the route label and the HTTP status, for example `cheapinference:400 …`. Read the label to learn which route failed and the status to learn why.

## Cache inspection

```sh
ls -l ~/.local/state/opencode-free-models/
```

One file per discovered source, named `freemodels-<key>.json`. A file that is absent means the source never completed a fetch. A file older than six hours means the next start retries the network.

```sh
python3 - <<'PY'
import json, pathlib
for path in sorted(pathlib.Path.home().joinpath(".local/state/opencode-free-models").glob("*.json")):
    data = json.loads(path.read_text())
    print(path.name, data["fetched_at"], len(data["models"]))
PY
```

The `min_context` stored beside the models matters. A cache written under a 200,000 gate is not reused under a different gate, because the old file has already dropped models the new gate would keep.

## Measuring time to the first token

Use at least four pings. One ping is a cold-start artifact.

On 28 November 2026, two-ping sweeps put most routes near six seconds. A four-ping sweep the next day showed Kilo Super VL averaging 1.15 s (median 1.05, best 0.80), CheapInference Beam 1.17 s, Kilo Beam 1.23 s (best 0.67), Nous Step 2.73 s, and BlockRun Lightning 2.95 s with one 8.09 s outlier.

The Artificial Analysis table is a relative model score. Do not quote the table as gateway latency; the table measures the model behind the gateway, not the gateway in front of the model.

## Failure signatures

| Signature | Cause | Fix |
|---|---|---|
| `cheapinference:400 … Every route for beam-free rejected this request` | long tool history | `retryOn400` summary adapter, already in place |
| `…missing tags` / `…missing user tag` | Nous free request without a user tag | `extraBody: { tags: ["user=opencode"] }` |
| `PROMOTION_MODEL_LIMIT_REACHED` | Kilo account promotion cap | wait for the cap to reset, or use another route |
| `(code: deadline)` in an SSE event | the gateway reached its own overall deadline | nothing to repair in the plugin; the next route follows |
| A model answers that no image was attached | vision part arrived as `type: "file"` and was not mapped | the shared streamer maps image files to `image_url`; check that mapping survived the edit |
| Empty model list on a cold start | no cache and the network fetch failed | expected; a cold start with no cache contributes nothing |

## What not to verify

- Do not re-run a check that a subagent already ran with the same inputs. Duplicate checks waste time and prove nothing new.
- Do not treat a build log as a correctness proof. A green compile proves the code parses, not that a route answers.
- Do not rank gateways from a single ping, and do not spend credits to prove a key works. A `GET /models` is enough for a key; a generation probe needs only a free model.
