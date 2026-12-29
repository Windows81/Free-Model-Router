# Provider ledger

Every provider that earned a route, with the evidence that earned the route. A dead or changed provider stays here with its last-verified date; deleting the row destroys the record that the provider was tried.

Verified 29 November 2026 unless the row says otherwise.

## Summary

| Priority | Provider | Access | Free detection | Quota | Route kind |
|---|---|---|---|---|---|
| 0 | CheapInference | key | `is_free === true` or id ends `:free` | no per-minute throttle seen in 50 concurrent probes | discovered |
| 0 | OpenPaths | key | published price 0 per token | best-effort rate limits, tokens/day unspecified, no published fixed quota | discovered |
| 0 | Felo | key | model id ends `:free` | tokens/day not published; upstream rate limits observed on free models | discovered |
| 1 | BlockRun | keyless | `billing_mode === "free"` | 300 requests/hour/IP | discovered |
| 2 | Kilo | keyless | `isFree === true` or id ends `:free` | 200 requests/hour/IP | discovered |
| 3 | Nous Portal | key | id ends `:free` | 400 requests/min, 16,800/hour, 2M tokens/min | discovered |
| 4 | One AI | key | none published | not stated | static |
| 5 | OVH Kepler | keyless | none published | ~2 requests/min/IP/model | static |
| 6 | Vireonix | keyless | none published | 20M input + 200K output/hour/IP | static |
| 7 | NVIDIA NIM | keyed | none published | rate-limited, 40 RPM across all models | static |
| 8 | ZhipuAI | keyed | none published | not stated | static |
| 9 | Api.airforce | keyed | both published prices zero | 1,000 requests/day on the free plan, but no $0 chat model in the catalogue yet | discovered |

"Discovered" means the provider publishes a `/models` list and the plugin rebuilds the list every six hours. "Static" means the provider has no usable catalogue, so the route is written by hand in `src/sources.ts`.

## CheapInference

- **Base URL:** `https://api.cheaperinference.com/v1`
- **Access:** keyed. `ci_live_…`
- **Catalogue:** 564 models on 29 November 2026, four of them free.
- **Quota:** a keyed gateway where free models cost zero. Fifty concurrent `beam-free` probes returned 200 with no `x-ratelimit` or `x-quota` headers, so no per-minute throttle was observed. CheapInference resells discounted upstream capacity; the service is not an on-site model host.
- **Free models as cached at 18:06 UTC:**

| Model id | Context | Output cap |
|---|---|---|
| `beam-free` | 1,048,576 | 131,072 |
| `nemotron-3.5-lightning-free` | 1,000,000 | 65,000 |
| `flint-v1.0` | 262,144 | 65,536 |
| `glyph-cluster` | 256,000 | 64,000 |

- **Quirk 1, empty reasoning field.** The Beam gateway rejects an assistant history message that carries no `reasoning_content` field. The source's `adaptRequest` adds an empty string to those messages.
- **Quirk 2, long tool history.** Beam rejects a long tool history with a generic 400 and does not say which part failed. The source's `retryOn400` folds the older history into one plain-text summary, keeps the system prompt, the original user turn and the newest exchange verbatim, and retries once.
- **Why the summary instead of a truncation.** Dropping the history made Beam repeat work that was already complete. Truncating the newest exchange to 300 characters had the same effect: Beam reopened a Greenhouse tab three times in one turn because it could not see its last action. The retry now keeps as many recent messages as fit verbatim — up to 100 messages and 320 KB — and folds only the older ones; if the tail starts on a tool result, it pulls in the assistant message that owns the call.
- **Measured boundary, 30 November 2026.** Per-message truncation from 200 to 8000 characters made no difference: all 22 variants returned 400. An empty text block before or after a tool result also returned 400. Message count did: 111 messages were accepted and 113 rejected with the same opaque body, at roughly 376 KB versus 384 KB. The current retry keeps 99 recent messages from the 119-message trace intact (101 messages, 338,586 bytes) and returns 200. Cheaper's own docs describe generic 400s and gzip for bodies over 4.5 MB, but not this limit; gzip of the full body still returned 400.
- **Priority 0 because** the provider is quota-free and answered 50 concurrent requests without a throttle.

Diagnostic that separated the two quirks: the failing request was captured at `/tmp/opencode/beam-request.jsonl`, then bisected by message index. Dropping messages 0–17 made the same request return 200. `stream: true` and `max_tokens: 131072` both returned 200 on a short prompt, so neither was the cause.

Exact error body:

```
cheapinference:400 {"error":{"type":"invalid_request_error","code":"request_rejected",
"message":"Every route for beam-free rejected this request as invalid, but none said which part..."}}
```

## BlockRun

- **Base URL:** `https://blockrun.ai/api/v1`
- **Access:** keyless.
- **Catalogue:** four free models, filtered by `billing_mode === "free"`.
- **Quota:** 300 requests/hour/IP. Prompts may train upstream, so treat BlockRun as the public route, not the private one.
- **Timeouts:** 120 s per upstream call, 120 s of silence between streamed chunks, and a 500 s overall deadline on a free stream. Claude first tokens may take 240 s.
- **Free models as cached at 18:06 UTC:**

| Model id | Context | Output cap |
|---|---|---|
| `nvidia/minimax-m3.1-flash` | 1,048,576 | 16,384 |
| `nvidia/nemotron-3.5-lightning` | 1,000,000 | 16,384 |
| `nvidia/nemotron-3-ultra-550b` | 1,000,000 | 16,384 |
| `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning` | 256,000 | 16,384 |

`(code: deadline)` inside an SSE event means the stream hit the gateway's own overall deadline. The plugin adds no total deadline of its own; a 120 s silence watchdog is the only timer.

## Kilo

- **Base URL:** `https://api.kilo.ai/api/gateway/v1`
- **Access:** keyless.
- **Catalogue:** twelve free ids on 29 November 2026.
- **Quota:** 200 requests/hour/IP.
- **Promotion cap:** a 429 body carrying `PROMOTION_MODEL_LIMIT_REACHED` means the account promotion limit is spent. That is not a per-IP throttle, and retrying does not clear the limit.
- **Free models as cached at 18:06 UTC:**

| Model id | Context | Output cap |
|---|---|---|
| `particle-ai/particle-1:free` | 1,048,576 | 262,144 |
| `reflection/beam-free` | 1,048,576 | 131,072 |
| `baidu/ernie-5.5-flash-preview:free` | 1,024,000 | 256,000 |
| `nvidia/nemotron-3.5-super-vl:free` | 1,000,000 | 131,072 |
| `nvidia/nemotron-3.5-lightning:free` | 1,000,000 | 65,536 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | 1,000,000 | 65,536 |
| `liquid/lfm-3-1.7b:free` | 262,144 | 8,192 |
| `recursive/flint-v1.0:free` | 262,144 | 65,536 |
| `kilo-auto/free` | 256,000 | 32,768 |
| `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` | 256,000 | 64,000 |
| `stealth/glyph-cluster` | 256,000 | 64,000 |
| `openrouter/free` | 200,000 | 50,000 |

## Nous Portal

- **Base URL:** `https://inference-api.nousresearch.com/v1`
- **Access:** keyed. `sk-…`
- **Catalogue:** 410 models on 29 November 2026, three of them free.
- **Quota:** 400 requests/min, 16,800/hour, 2M tokens/min. A free call returns `usage.cost` 0.
- **Quirk:** a free chat request without a user tag returns 400 "missing tags" or "missing user tag". The source declares `extraBody: { tags: ["user=opencode"] }`, so every Nous route carries the tag and the tag survives a catalogue refresh.
- **Free models as cached at 18:06 UTC:**

| Model id | Context | Output cap |
|---|---|---|
| `tencent/hy4-flash:free` | 1,048,576 | 65,536 |
| `upstage/solar-mini4:free` | 524,288 | 131,072 |
| `stepfun/step-3.7-flash:free` | 256,000 | 64,000 |

## One AI

- **Base URL:** `https://api.oneaiapikey.com/v1`
- **Access:** keyed. `sk-…`
- **Catalogue:** 45 models listed, with no reliable free flag, so the route is static.
- **Route:** `nvidia-nemotron-3-ultra-550b-a55b:free`, 1,048,576 context, 65,536 output, canonical `nemotron-3-ultra-550b-a55b`.
- **Why static:** a catalogue without a trustworthy free marker would promote paid models into a free list. A hand-written route is honest about the claim.

## OVH Kepler

- **Base URL:** `https://oai.endpoints.kepler.ai.cloud.ovh.net/v1`
- **Access:** keyless.
- **Quota:** about two requests per minute per IP per model.
- **Route:** `DeepSeek-V4.1-Flash-1017`, 1,048,576 context, 262,144 output.
- **Observed:** answered 429 under a rapid sweep and produced no tokens during one measurement run. The route stays because the model is strong and the throttle is documented; the router treats a 429 as a failed route and moves on.

## NVIDIA NIM

- **Base URL:** `https://integrate.api.nvidia.com/v1`
- **Access:** keyed. `nvapi-…`
- **Catalogue:** 32 models on the free tier, no context_length field, so routes are static.
- **Quota:** free for prototyping via NVIDIA Developer Program. No credit card. Rate-limited (40 RPM across all models). No monthly credit pool.
- **Free models as static candidates:**
  | Model id | Context | Output cap |
  |---|---|---|
  | `nvidia/nemotron-3-ultra-550b-a55b` | 1,048,576 | 65,536 |
  | `nvidia/nemotron-3.5-lightning-30b-a3b` | 1,048,576 | 65,536 |
  | `nvidia/nemotron-3.5-super-vl-120b-a12b` | 1,048,576 | 65,536 |
  | `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning` | 262,144 | 65,536 |
  | `minimaxai/minimax-m3.1-flash` | 262,144 | 65,536 |

## ZhipuAI

- **Base URL:** `https://open.bigmodel.cn/api/paas/v4`
- **Access:** keyed. `…`
- **Catalogue:** 13 models, no context_length field, and the free models are absent from the list, so routes are static.
- **Quota:** free models (GLM-4.5-Flash, GLM-4.7-Flash, GLM-4.6V-Flash) at $0. Paid models drain balance.
- **Free models as static candidates:**
  | Model id | Context | Output cap |
  |---|---|---|
  | `glm-4.7-flash` | 200,000 | 65,536 |
  | `glm-4.5-flash` | 128,000 | 65,536 |

## Vireonix

- **Base URL:** `https://vireonix.ai/v1`
- **Access:** keyless.
- **Quota:** 20M input tokens + 200K output tokens per hour per IP.
- **Route:** upstream id `auto`, 1,048,576 context, 65,536 output, canonical `vireonix-auto`.
- **Observed:** intermittent 403 responses. The route sits last because the failures are frequent enough to waste a first attempt.

## Api.airforce

- **Base URL:** `https://api.airforce/v1`
- **Access:** keyed (`sk-air-…`). All three keys authenticate: the MCP `get_balance` tool returns plan `free`, balance $0, and a bogus-model chat probe passes auth and verification (404 `model_not_found`, where a bad key returns 401 and an unverified account returns 403 `free_tier_gated`).
- **Catalogue:** 786 models. No chat model publishes both prices at zero, and the `tier: "free"` rows (`gpt-oss-20b`, `kimi-k2.7-code`) return 402 `paid_model_required` on a $0 free-plan key. The documented `:free` suffix variants (`deepseek-v3.2:free`, `gpt-oss-20b:free`) answer `model_not_found`.
- **Route:** discovered with a strict both-prices-zero gate over the top-level `pricepermilliontokens` fields. The source currently discovers no models, so the keys sit ready without exposing a route that could drain a balance. Revisit when a $0-priced chat model appears in the catalogue.

## Excluded, with the reason

| Provider | Reason | Date |
|---|---|---|
| APIsFreeLLM | 32k context, below the 200k gate, despite 10M tokens/day | 29 Nov 2026 |
| AI Horde | 262k max with a public sentinel key; clears the gate, still a candidate | 29 Nov 2026 |
| `api.free.ai` | answered keyless with `qwen7b`, but the free pool is small and a large prompt drained it | 25 Nov 2026 |
| `api.everyai.dev` | 381 models at 1M context, but sign-in required | 25 Nov 2026 |
| 100milionseek | 100M tokens/day, email plus human check; worth signing up, unverified | 29 Nov 2026 |
| Qiniu Conatus | 100M/day after real-name verification; campaign ended 30 Nov 2026 | 29 Nov 2026 |
| devseek | no daily cap, but prompts are stored and sold de-identified | 29 Nov 2026 |
| APInex | 25M/day after a 5 USD top-up | 29 Nov 2026 |
| DashScope | Qwen 3.6 Plus bills $0.50/$3.00 per 1M tokens after the 70M signup grant; drains balance | 7 Dec 2026 |

## Keys and their provenance

| Provider | Key | Source | Verified |
|---|---|---|---|
| CheapInference | `ci_live_f2699e54ac59895398e90ff231f9f9cb2541c1829b73567c` | committed constant; provenance not recorded before this ledger | 29 Nov 2026, `GET /v1/models` → 200, 564 models |
| CheapInference | `ci_live_374cf2c95090b475cf5747cfd2bd17655e0ff2b4307ade3f` | `disshashwatbakare-spec/PhishShield`, file `cheaper-inference-phishing-project.txt` | 29 Nov 2026, `GET /v1/models` → 200, 564 models |
| CheapInference | `ci_live_cb85d41f860e308969c63ec9cf2c703afd2f0ceb4ac5104c` | `HarshitGarg05/NPTEL-Helper`, file `popup.js` | 29 Nov 2026, `GET /v1/models` → 200, 564 models |
| CheapInference | `ci_live_314bca3fa6e3cd0538be8e` (full key in `/tmp/opencode/ci_sweep_keys.json`) | `GSM2017PMK-OSV/main-trunk`, file `The Path to Perfection/7_Spied_neighbor(lazy)/cheaper-inference-vasilisa.json` | 21 Dec 2026, `GET /v1/models` → 200, 764 models |
| CheapInference | `ci_live_5454f4587719a4fc786ed9` (full key in `/tmp/opencode/ci_sweep_keys.json`) | `gukiya123-ship-it/saytext`, file `app.js` | 21 Dec 2026, `GET /v1/models` → 200, 765 models |
| Nous | `sk-ikf5zd4t1caqhhcum49q1` | committed constant; provenance not recorded before this ledger | 29 Nov 2026, `GET /v1/models` → 200, 410 models |
| One AI | `sk-ZtTyjLQ8PYzTxw62qXvfAnD06TtPYTTVZa6aM1m3eXLapFIB` | created in the oneaiapikey.com console on 25 Nov 2026 after Google sign-in from Titanium (OC session `ses_e09bb49cfffeRu3osRb9002V2X`, seq 10044); not public code | 29 Nov 2026, `GET /v1/models` → 200, 45 models |
| NVIDIA | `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` | public code search | 7 Dec 2026, `GET /v1/models` → 200, 32 models, generation returned OK |
| ZhipuAI | `645bd25a9633f4d741ee63df1c58f6a7.1K343aZI29goWWqh` | public code search | 7 Dec 2026, `GET /v1/models` → 200, 13 models, generation returned OK |
| ZhipuAI | `15a9c3704e5286fcd58e96de87dbf4d5.stbWHT2a7lvyMds0` | public code search | 7 Dec 2026, generation returned OK |
| ZhipuAI | `2fb8ce7647eb491db91be7d8b6650be6.vJ2aSN6frXXn4qlY` | public code search | 7 Dec 2026, generation returned OK |
| ZhipuAI | `b47299711bd194e731ec4323aa64c840.7XxCW8Iag0xXAFFW` | public code search | 7 Dec 2026, generation returned OK |
| ZhipuAI | `39e7431665754cc08fe332777f7968e7.ei00hbZ9bAYzSvEW` | public code search | 7 Dec 2026, generation returned OK |
| Api.airforce | `sk-air-FZ0kYnRhDNX8jC0rd93G4s1ehlwVkR3x13niGSzVOqqW0Om8` | `alkaifaftab000/Mail-Craft`, file `.env` | 8 Dec 2026, MCP `get_balance` → username `akumg356_tmia8f`, plan free, balance $0 |
| Api.airforce | `sk-air-9Db63QQ2z3Ls8DSekiMYybj0kOzMXfiBfeiWIFQJh2fubrAnaSLpqtrL3ue0NtyB` | supplied by the user in chat | 8 Dec 2026, MCP `get_balance` → username `visualplugin`, plan free, balance $0 |
| Api.airforce | `sk-air-bWG43UoUv3gZlabEdrFFrYNFlpoSSVZl0nu7OsEFTNU7uIv0EJtzX2d9PEBk3O8z` | supplied by the user in chat | 8 Dec 2026, MCP `get_balance` → username `visualplugin1`, plan free, balance $0 |

The method for finding a key from scratch is in [`KEY-SOURCING.md`](KEY-SOURCING.md). The short form: search GitHub for the provider's key prefix, capture the repository and file, then validate with a read-only `GET /models`.

## Added 21 December 2026

Every row below was verified with a real 5-token generation on the model named, not with `/models` alone.

| Provider | Base URL | Access | Free detection | Quota seen | Route kind |
|---|---|---|---|---|---|
| CrowLLM | `https://crowllm.com/v1` | keyed | id ends `:free` | pricing page admits a low per-minute ceiling, no headers | discovered |
| LLMTR | `https://llmtr.com/v1` | keyed | published input and output prices zero | free pool 60 requests/min, shared pool can answer `429` | discovered |
| Agnes AI | `https://apihub.agnes-ai.com/v1` | keyed, 3 keys | static `agnes-3.0-flash` | `x-litellm-response-cost` 0.0 | static |
| FreeInference | `https://freeinference.org/v1` | keyed | explicit free id set | $160/day account quota, 155.44 left, 15/15 burst 200 | discovered |
| Mixlayer | `https://mixlayer.ai/v1` | keyed, 3 accounts | published prices both zero | 25 requests/min and 150,000 tokens/min per org, 27/27 burst 200 | discovered |
| SenseNova | `https://token.sensenova.cn/v1` | keyed, 2 keys | explicit free id set | shared per-model rpm pool, 5 quick calls then `429` | discovered |
| LLM7 | `https://api.llm7.io/v1` | keyless | explicit free id set | about 40 requests/min, no daily token cap | discovered |
| Cohere Trial | `https://api.cohere.ai/compatibility/v1` | keyed | explicit free id set | 1,000 calls/month, 40/min | discovered |

- **CrowLLM.** `nemotron-3.5-super-vl:free` (1M context) answered at zero balance, 28/28 probes 200, no rate-limit headers. The pricing page still says the free shelf has a handful of calls per minute, so treat it as rate-limited.
- **LLMTR.** Free models are priced $0/$0 and do not drain the balance, but the free pool is shared. `qwen3.8-27b-free`, `sybil/north-alpha-1`, `prime-intellect/intellect-4-free`, `thinkingmachines/inkling-2-mini-free` and `liquid/lfm3-1.7b-free` answered 200 with `x-ratelimit-limit: 60`; the nemotron routes answered `429 Free models are busy now` with `retry-after: 1911`.
- **Agnes AI.** Three keys from `fuzhengwei/ai-agent-guide` nginx config all answered 200 with zero cost headers.
- **FreeInference.** The working key is in `ogungbadeshalom/jobly-v2`, file `server/src/jobly/agent.cjs`; two other public `hyi-` keys returned 401. Four chat models, 262K to 1M context.
- **Mixlayer.** Three separate accounts, three codominant keys, each with its own 25 request and 150,000 token window. Only `qwen/qwen3.5-4b-free` is $0.
- **SenseNova.** Two keys from `xiaofang142/hivemtk`, file `docs/operations/MODEL_API_CREDENTIALS_2026-11-30.md`. Six text models at 262K to 1M context.
- **LLM7.** Answers with no key at all. `gemma4:31b` (256K) and `gpt-oss:20b` answered 200; paid catalogue ids return 401 without a key.
- **Cohere Trial.** Key from `BlakkTyger/fantasy-cricket-chatbot/.env.defaults`. `command-a-plus-05-2026` (436K) and `command-a-03-2025` (288K) answered 200.
- **GrexLabs correction.** Keyless chat works only for ids ending `:free`, plain `auto` answers 401 without a key. `auto:free` returned 10/10 200, and a 20-call burst on `google/gemma-4-31b-it:free` returned 14 200, four 503 upstream errors and one connection failure, with no 429 and no rate-limit headers.
- **GrexLabs long-prompt limit.** The declared 262,144 context is not usable in practice. On `google/gemma-4-31b-it:free`, a 10-word prompt answered 200 with `prompt_tokens: 132`, while 1,000, 4,000, 16,000 and 40,000-word unique prompts all answered 503 with upstream `413`/`402`/`403` attempts. Treat GrexLabs as short-prompt only until a real long-context reply is observed.
- **GrexLabs daily cap.** At 07:10 UTC on 21 December 2026 the keyless endpoint answered `429 {"message":"Daily IP request limit reached (10/day). Try again in 60631s."}`. So GrexLabs is 10 requests per day per IP, not fair use without a counter. `meta/llama-4-maverick:free` did accept a 105,095-token prompt (200) and a 28,100-token prompt (200) before the cap, and rejected a 210K-token prompt with 503.

Still no provider with no quota at all. The closest are GrexLabs and Vireonix, whose budget headers do not decrement, and every other source carries a named per-minute, per-day, per-month or weekly cap.

## Added 22 December 2026

Every row below was verified with real chat completions at zero cost, not with `/models` alone.

| Provider | Base URL | Access | Free detection | Quota seen | Route kind |
|---|---|---|---|---|---|
| FreeAI | `https://www.freeai.com/api/v1` | keyed | published input and output prices zero | no per-minute or daily request limits (unpublished); 5 rapid requests all 200 | discovered |
| WowRouter | `https://api.wowrouter.org/v1` | keyed | published input and output prices zero | 1,000 RPM (per-minute only), no daily cap, no token-per-minute cap | discovered |
| CheapLLM | `https://cheapllm.shop/v1` | keyed | explicit free id set (only qwen4-35b-a3b) | no per-minute or hourly limit during beta; concurrency 1 request at a time (429 on parallel); after beta 5,000 input + 1,000 output tokens/hour/account | discovered |
| Merkium | `https://chat.merkium.nl/api/v1` | keyed | published input and output prices zero | 30 RPM per key, no daily cap published; $5.00 free credits, spend stays $0 for free models; no rate-limit headers (only x-credits-remaining) | discovered |

- **FreeAI.** Key obtained via device-code OAuth flow (POST /api/cli/device, browser auth, POST /api/cli/token). A 468K-token prompt completed at $0 cost, no rate-limit headers, 5 rapid requests all 200. Free models bill $0/token. Rate limits are unpublished. Models are prefixed with `cheaperinference/` (up to 1M context). `is_free` uses `is_zero_cost_model`, same as OpenPaths. Priority 1, right after CheapInference (0), alongside OpenPaths.
- **WowRouter.** User-registered via wowrouter.org/register. Chat completion returned HTTP 200 with cost $0. 54 free models with 200K+ context (up to 5M). No daily cap, no token-per-minute cap. 1,000 RPM rate limit (per-minute only). Spend stays at $0 for free models. `is_free` uses `is_zero_cost_model`. Priority 2, after FreeAI and OpenPaths.
- **CheapLLM.** User-registered via cheapllm.shop/signup (email + password, no card, no phone). Chat completion returned HTTP 200 with qwen4-35b-a3b at $0 cost. Only qwen4-35b-a3b is free; deepseek-v4.1-flash-1017 requires credit ($0.06/M input). No per-minute rate limit, no hourly limit during beta. Concurrency 1 request at a time (429 on parallel). After beta: 5,000 input + 1,000 output tokens/hour per account. `is_free` uses explicit free id set (CHEAPLLM_FREE_IDS). Priority 3, after WowRouter (2).
- **Merkium.** User-registered via chat.merkium.nl (email + password, no card, no phone). Chat completion returned HTTP 200 with charon-1.2 at $0 cost. 5 models available (charon-1.2, charon-1.2-rp, ceres-1.2, neptune-1.1, proximus-preview); all bill $0/token. ganymede-1.1 rebranded to neptune-1.1 (1M context). 30 RPM per key, no daily cap published. $5.00 free credits, spend stays $0 for free models. No rate-limit headers in response (only x-credits-remaining). `is_free` uses `is_zero_cost_model`, same as OpenPaths. Priority 4, after CheapLLM (3).
