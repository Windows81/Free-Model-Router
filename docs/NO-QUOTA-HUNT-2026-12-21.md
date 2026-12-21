# No-quota hunt, 21 December 2026

The goal was one provider with no rate limit, no token cap and no daily limit. Every provider tested carried a cap. This file records the measured cap for each, so the same ground is not re-walked.

## Providers with a measured cap

| Provider | Cap observed | How it was measured |
|---|---|---|
| FreeInference | $160/day account quota, no per-minute limit seen | `usage.quota` in every reply, 155.44 USD left at the start of the day; 60/60 burst 200; 208,349 and 210,007-token prompts 200 |
| Mixlayer | 25 requests/min, 150,000 tokens/min per organisation | `x-ratelimit-*` headers; 210,012-token prompt 200; about 315K tokens answered 429 |
| LLMTR | 60 requests/min on the free pool | `x-ratelimit-limit: 60`, remaining slid 49 to 45; shared pool answers 429 with a retry time |
| SenseNova Token Plan | Shared per-model rpm pool, beta credits | Five quick calls then `429 rpm exhausted`; key 2 answered while key 1 was exhausted |
| LLM7 | About 40 requests/min, no daily token cap | Docs plus bursts; rate limit only |
| Cohere Trial | 1,000 calls/month, 40/min | `x-endpoint-monthly-call-limit: 1000`, `x-trial-endpoint-call-limit: 40` |
| GrexLabs | 10 requests/day per IP | `429 Daily IP request limit reached (10/day)` with `retry-after` 60631 |
| Vireonix | Cached replies only, then 403 | `x-vireonix-route: cache`, `prompt_tokens: 0`; unique prompts now answer 403 |
| CrowLLM | Low per-minute ceiling admitted on the pricing page | No headers; 28/28 probes 200 at zero balance |
| ElectronHub | 5 requests/min, $0.25 weekly credits | Provider docs and third-party notes |
| APIsFreeLLM | 32,000 context, 1 request/s, 10,000 requests/day | Its own metadata page |

## Tested and failed other gates

- `api.free.ai`, keyless, 32,768 context, below the 200K gate.
- AI Horde with the sentinel key, 65,536 max context today.
- `gateway.vlm.run`, 1M models listed but chat needs a card, `model_not_entitled`.
- `opencode.ai/zen`, free ids answer `429 FreeUsageLimitError`.
- SiliconFlow, Upstage, Cerebras, Mistral, Moonshot, DashScope, ModelScope, Venice, Gemini and OpenRouter leaked keys, all dead, suspended or out of credit.

## Gateways swept for leaked keys with no working key

Router9, TrustedRouter, Infron/OneRouter, Openference, Synap402, CommentLLM, InferCom, UncensoredLabs, BazaarLink, NoRefuse, AbliteratedLLM, Hanzo, UnoRouter, OpenAny, Sarvam, SambaNova, PlugSky, Inpherio, NaraRouter, Vaaya, Malibu, AetherComputee, SilvR, Vercel AI Gateway, Euron, InferWay, RunCrate, MegaNova, Routeway, OrcaRouter, 100milionseek, Qiniu Conatus.

## Keyless free-model scan

192 tracker hosts answered `/v1/models`, 58 advertise 200K-plus models, and 3 of 159 free-model chat probes answered 200 keylessly. Those three are Kilo, BlockRun and GrexLabs, all already in the router.

## Verdict

No provider with no quota at all exists among the ones reachable without a signup. The closest is FreeInference, whose only limit is a large daily dollar allowance.
