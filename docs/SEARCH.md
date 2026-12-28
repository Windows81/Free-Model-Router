# Search playbook for free LLM endpoints

Use this to find *new* candidates. Every candidate then goes through the
verification runbook in `SKILL.md` — a search hit is never proof of access.

## Discovery surfaces, in order of yield

1. Trackers with machine-readable data. Pull `https://freellmapi.link/data.json`
   with `probe.py tracker`; its `sites[]` has `base_url`, `tokens_per_day`,
   `card_required`, `phone_required`, `free_type`, `last_updated`. Other
   trackers: `freellmapi.co`, `llmlatency.dev`, `aiymao.com/api-credits`,
   `aifree.dev`, `mvalentsev.github.io/awesome-free-ai-coding`.
2. The trackers' "What's new" and RSS feeds. New providers appear there days
   before any blog post. Treat removals as historical records, not erasures.
3. GitHub code search (browser UI first; the API bucket is small and burns
   fast). Search for config keys and response headers, not descriptions:
   `"billing_mode": "free"`, `"context_window"`, `"x-quota-remaining"`,
   `"tokens_per_day"`, `":free"`, `"no api key" "chat/completions"`,
   `free-llm-api`. Read the repo's README, model list and auth code.
4. Forges outside GitHub: Codeberg, GitLab, Gitee, Gist, Hugging Face Spaces,
   Radicle, sourcehut, public Gitea instances. Low or zero stars stay eligible.
5. Regional forums and communities: Hacker News, Reddit, Lobste.rs, Telegram
   channels, Discord servers, V2EX, Habr, ProjectSyndicate, developer mailing
   lists. Search in the local language, not only English.
6. Shodan is discovery only. Useful queries: `http.html:"chat/completions"`,
   `http.html:"openai-compatible"`, `product:"llama.cpp"`, `"v1/models"`.
   Never probe a Shodan-discovered host — those are other people's servers,
   not licensed free services.
7. Wayback Machine for offers that disappeared: recover the old pricing or
   docs page to learn the provider name, then check whether it came back.

## Search phrases by language

English:
- `anonymous inference endpoint`, `public no-auth LLM gateway`
- `free LLM API no api key 2026`, `"no signup" "chat/completions"`
- `"free forever" "tokens/day" API`, `"uncensored free AI API"`
- `"openai compatible" "no key" "rate limit"`

Russian:
- `бесплатный LLM API без ключа`
- `анонимный API нейросети без регистрации`
- `бесплатный API ИИ без ключа`, `открытый API языковой модели`

Chinese:
- `无密钥 AI API`, `免费匿名大模型接口`, `免注册 大模型 API`
- `免费大模型API 无需密钥`, `白嫖 API`, `免费 LLM API 无限额度`

Japanese:
- `APIキー不要 LLM API`, `登録不要 AI API`, `無料 LLM API キーなし`

Korean:
- `API 키 없는 무료 AI API`, `가입 없는 무료 LLM API`, `무료 LLM API 키 없이`

Turkish:
- `API anahtarı gerektirmeyen ücretsiz yapay zeka API`
- `kayıt gerektirmeyen LLM API`, `ücretsiz anonim yapay zeka API`

German:
- `kostenlose LLM API ohne Schlüssel`, `anonyme KI Inference API`
- `OpenAI API ohne Anmeldung`, `LLM API ohne API Key`

Arabic:
- `واجهة ذكاء اصطناعي بدون مفتاح API`
- `استدلال مجاني دون تسجيل`, `API نماذج لغوية بدون مفتاح`
- `واجهة استدلال عامة دون مصادقة`

Spanish:
- `API de IA gratuita sin clave`, `API de LLM sin registro`
- `inferencia anónima sin API key`

Portuguese:
- `API de IA gratuita sem chave`, `API LLM sem cadastro`
- `inferência anônima sem chave de API`

French:
- `API IA gratuite sans clé`, `API LLM sans inscription`
- `inférence anonyme sans clé d'API`

Hindi:
- `बिना API की के निःशुल्क LLM API`, `बिना पंजीकरण AI API`

Indonesian:
- `API LLM gratis tanpa kunci`, `API AI tanpa pendaftaran`

Vietnamese:
- `API LLM miễn phí không cần khóa`, `API AI không cần đăng ký`

Polish:
- `darmowe API LLM bez klucza`, `API AI bez rejestracji`

Italian:
- `API LLM gratuita senza chiave`, `API IA senza registrazione`

Dutch:
- `gratis LLM API zonder sleutel`, `AI API zonder registratie`

## Adjacent terms (no "free AI" in the phrase)

These words rarely appear in "best free AI" lists, but they show up in provider
docs, READMEs and forum posts written by people who built a keyless endpoint.
Search them on their own, then follow the provider name back to its docs.

Access shape:
- `no signup`, `no registration`, `no account needed`, `anonymous access`
- `keyless`, `without an API key`, `API key optional`, `any placeholder works`
- `guest mode`, `guest access`, `ephemeral token`, `sessionless`
- `no wallet`, `zero balance`, `no top-up`, `no billing step`
- `public endpoint`, `shared endpoint`, `community endpoint`, `open relay`
- `personal and research use`, `non-commercial use`, `hobby tier`

Limit shape:
- `per IP`, `per-address limits`, `resets 00:00 UTC`, `daily allowance`
- `tokens/day`, `requests/day`, `RPD`, `TPD`, `TPM`, `RPM`
- `x-quota-remaining`, `x-ratelimit-remaining`, `Retry-After header`
- `concurrent requests`, `burst limit`, `shared capacity`
- `free forever`, `never expires`, `no trial period that ends`

Pricing shape:
- `billing_mode: free`, `zero-priced models`, `$0 model`, `:free model id`
- `credits that refund`, `signup credit`, `daily check-in`, `claim quota`
- `neurons`, `magicubes`, `AnyTokens`, `internal billing units`
- `free with paid plan`, `included with`, `no extra charge`

Client shape:
- `OpenAI-compatible base URL`, `drop-in replacement`, `works unchanged`
- `claude-code-router`, `set OPENAI_API_BASE`, `anthropic-compatible endpoint`
- `curl without Authorization`, `omit the Authorization header`
- `same format as Ollama`, `swap the base URL`

Model shape:
- `open-weight hosted`, `hosted alternative to a local rig`, `self-hosted API`
- `uncensored hosted model`, `no moderation layer`, `no keyword blocklist`
- `Nemotron`, `DeepSeek Flash`, `GLM Flash`, `gpt-oss`, `Inkling`, `Qwen`
- `long-context free tier`, `1M context`, `1,048,576 tokens`

Community shape:
- `proxy that removes the API key`, `bring your own key router`
- `public instance`, `demo instance`, `playground endpoint`
- `free router`, `aggregator`, `relay`, `gateway`, `token faucet`
- `free LLM API list`, `verified providers ledger`, `what's new RSS`

Adjacent terms in other languages:
- Russian: `без регистрации`, `без ключа`, `анонимный доступ`, `по IP`,
  `токенов в день`, `открытый эндпоинт`, `бессрочно`
- Chinese: `免注册`, `无需密钥`, `匿名调用`, `按 IP 限流`, `每日额度`,
  `白嫖`, `公开接口`, `永久免费`
- Japanese: `登録不要`, `キー不要`, `匿名利用`, `IP制限`, `日次上限`,
  `公開エンドポイント`
- Korean: `가입 불필요`, `키 없이`, `익명 호출`, `IP당 제한`, `일일 한도`
- Turkish: `kayıt gerekmez`, `anahtarsız`, `anonim erişim`, `IP başına`,
  `günlük kota`, `kalıcı ücretsiz`
- German: `ohne Anmeldung`, `schlüssellos`, `anonym`, `pro IP`,
  `Tageskontingent`, `dauerhaft kostenlos`
- Arabic: `بدون تسجيل`, `بدون مفتاح`, `وصول مجهول`, `لكل عنوان IP`,
  `حصة يومية`, `دائمًا مجاني`
- Spanish: `sin registro`, `sin clave`, `acceso anónimo`, `por IP`,
  `cuota diaria`, `gratis permanente`
- Portuguese: `sem cadastro`, `sem chave`, `acesso anônimo`, `por IP`,
  `cota diária`, `gratuito permanente`

## Query angles that keep paying off

- Headers and quota words: `x-quota-remaining`, `resets 00:00 UTC`,
  `per IP`, `requests/day`, `tokens/day`, `no card`, `no phone`.
- Model-family words: `Nemotron`, `DeepSeek V4 Flash`, `GLM Flash`,
  `Qwen3.8`, `gpt-oss`, `Inkling`, `free-ai`.
- Integration hints: `works with OpenCode`, `Claude Code base_url`,
  `OpenAI compatible`, `Anthropic Messages endpoint`.
- Context words: `1M context`, `1,048,576`, `long context free API`.

## Sources that answered on 25 November 2026

These produced live hits during the first run of the creative methods. Keep
them in the rotation; re-check each next month.

- Hacker News via Algolia (546 hits for "free llm api"):
  `https://hn.algolia.com/api/v1/search?query=free+llm+api&tags=story`
  Found `RelayFreeLLM`, `freellmapi.co`, `cheahjs/free-llm-api-resources`,
  `tashfeenahmed/freellmapi`.
- npm registry search:
  `https://registry.npmjs.org/-/v1/search?text=free%20llm%20api&size=20`
  Found `freelm`, `free-llm-api-provider`, `kyma-ai`, `everyai-core`.
- crt.sh (worked; `%` must be URL-encoded as `%25`):
  `https://crt.sh/?q=%25.free.ai&output=json`
  Revealed `api.free.ai`, `gpu4.free.ai`, `hunyuan.free.ai`, `media.free.ai`.
  The wildcard query `%free%api%` returned nothing. A `%.aihorde.net`
  query returned 502, so retry on another day before discarding.
- `g4f-working` daily no-auth list:
  `https://raw.githubusercontent.com/Free-AI-Things/g4f-working/main/working/working_results.txt`
  Hundreds of `Provider|Model|type` lines, refreshed daily at 06:00 UTC.
  These are g4f-server routes, not raw OpenAI endpoints — follow each
  provider name back to its own API before adding it to the chain.
- `gpt4free/g4f.dev` documents its own public endpoints at `g4f.dev` under
  `api-docs/` and `api/`. The guessed `api.g4f.dev` hostname did not resolve.

### Results of that run

- `https://api.free.ai/v1` — keyless generation succeeded with `qwen7b`,
  answered `OK`, routed to `Qwen/Qwen3-30B-A3B-Instruct`. A 240k-character
  prompt hit `Daily limit reached`, so its free pool is per token and small
  (published 30,000 tokens/day). Excluded from the 200k chain on capacity.
- `https://api.everyai.dev/v1/models` — 381 models, many at 1M context, but
  chat generation returned `401 sign in required`. Account required; keep as
  a signup lead, not keyless.
- `https://clawhosters.com/blog/posts/free-llm-api-openclaw` — useful 2026
  comparison of ten providers, but mostly trial credits and account tiers.

## Creative search angles (use when ordinary queries dry up)

Mine package registries instead of web pages. npm and PyPI packages that wrap
"free AI" usually hardcode a working base URL in their source or README.
Query `https://registry.npmjs.org/-/v1/search?text=free%20llm%20api` and
`https://pypi.org/pypi/<name>/json`, then grep the tarball for `/v1` URLs.

Mine GPT4Free-style provider directories. Projects such as `g4f` keep a folder
of provider classes, many of which call keyless endpoints. Fork the repo, read
every provider file and follow each base URL back to its own docs. A provider
that works there may still work on its own.

Mine MCP server registries. Model Context Protocol servers for "free LLM"
publish a config with `baseUrl` or `apiBase`. Search GitHub and the public MCP
registries for `apiBase` plus `no key`, then read the config files.

Search OpenAPI specs, not marketing pages. A spec with `security: []` or no
`securitySchemes` next to `/chat/completions` is a strong keyless signal. Query
for `openapi.json "chat/completions" "security"`, `swagger.json free llm`, and
ReadMe/SwaggerHub pages with no Authorize button.

Fingerprint the endpoint by its errors and headers. Exact strings such as
`FREE_TIER_RATE_LIMITED`, `free tier rate limit reached`, `x-quota-remaining`,
`billing_mode` and `no-cache quota` are often unique to one provider. Search
the literal string, then open the repo docs it appears in.

Mine certificate transparency logs. crt.sh indexes newly issued certificates
before search engines see the host. Query `https://crt.sh/?q=%25.example.ai`
for subdomains like `api.` or `free.` on a provider you already know, and use
`%free%` for wildcard discovery. This is discovery only — do not probe hosts.

Query Common Crawl's index for pages that mention a route plus a keyless
phrase. The index API at `index.commoncrawl.org` is free and covers pages that
search engines drop. Look for `chat/completions` near `no api key`.

Use structured forum APIs instead of web search. Hacker News has Algolia search
at `hn.algolia.com/api/v1/search?query=free+llm+api&tags=show_hn`; Reddit and
Lobste.rs have JSON endpoints. Search historical Show HN and launch posts —
the author often names the free endpoint in a comment.

Traverse awesome-list links transitively. Take one list, follow every repo it
links, then read that repo's own "similar projects" section. Three hops usually
reaches zero-star projects that no tracker lists.

Read browser extension bundles. Free-AI extensions ship their endpoint URLs in
minified JavaScript. Download from the Chrome Web Store or Addons.mozilla.org,
unzip, and grep for `https://` near `/v1/chat/completions`. Check terms before
using anything found this way.

Mine client config presets. Cline, Roo Code, Aider and Claude Code router
presets carry `apiBase` values for free providers. Search for their config
files with `"free"` in the model ID and collect the base URLs.

Use alternate search engines with different indexes: Mojeek, Brave, Yep,
Marginalia, and public SearXNG instances. A query that returns nothing on
Google often returns results on Yandex or Mojeek, especially in non-Latin
scripts.

Search by date and changelog, not by topic. Trackers publish "What's new" and
RSS feeds; GitHub repositories publish release notes. A new free offer appears
there before any list article. Query the last 30 days only.

Revisit dead offers with the Wayback CDX API. A provider that shut down its
free tier may have relaunched under the same domain. Pull the old pricing page,
note the exact offer name, then search that name for a current page.

## Classification rules (keep the ledger honest)

- `KEYLESS`: a real generation succeeded with no key, cookie, session or
  placeholder. A working `/models` route alone proves nothing.
- `PLACEHOLDER`: a public sentinel such as `0000000000` or `free` is accepted.
  Keep it in a separate list; it is not strict keyless.
- `ACCOUNT`: signup or a dashboard key is required. Record the published quota,
  but do not claim it works until a key exists.
- `PAID`: x402, top-up-gated, card-required or trial credit. Not free forever.
- `DEAD`: Cloudflare 1010, 403 on every route, retired offer. Keep the entry
  with its last-verified date instead of deleting it.
- Record for every test: UTC timestamp, HTTP status, exact model ID, a short
  response excerpt, the response's quota headers, and the source URL.
  Never record or print a private key.

## Best structured free-tier source found (28 November 2026)

`cheaper-inference/OmniRoute` on GitHub publishes a hand-curated free-tier
catalog that is better than any search result:

```sh
curl -sL https://raw.githubusercontent.com/cheaper-inference/OmniRoute/main/open-sse/config/freeModelCatalog.data.ts
```

453 model rows across 73 providers, each with `monthlyTokens`, `creditTokens`,
`freeType` (`keyless`, `recurring-daily`, `recurring-monthly`,
`recurring-uncapped`, `one-time-initial`) and a `tos` verdict
(`ok`, `caution`, `ambiguous`, `avoid`). Parse it with the regex

```text
\{ provider: "([^"]+)", modelId: "([^"]+)", displayName: "([^"]+)", monthlyTokens: (\d+), creditTokens: (\d+), freeType: "([^"]+)", poolKey: "([^"]+)", tos: "([^"]+)"
```

then aggregate per provider. Filter `tos: avoid` out before wiring anything: it
marks providers whose free access breaks their terms or depends on scraped web
sessions, which is also why this catalog's keyless rows (`agy`, `blackbox`,
`duckduckgo-web`, `muse-spark-web`) are not usable in a plugin.

Snapshot 28 November 2026, recurring monthly tokens per provider: xkiro 5.85B /
39 models (caution), mistral 5B / 5, nara 1.68B / 8, api-airforce 168M / 7,
bluesminds 158M / 22, llm7 150M / 4, bazaarlink 115M / 32, cloudflare-ai 30M /
9, sambanova 30M / 5, huggingchat 12M / 24, modelscope 12M / 2, cohere 4.8M / 6,
navy 4.5M / 1 (ok), huggingface 1.2M / 6, openrouter 1.2M / 3, morph 800k / 2.

A provider on this list is a lead, not a verified route: still run `probe.py
models` for the 200k context gate and `probe.py gen` for a real keyless reply.

### Infron verified 28 November 2026

Base `https://llm.onerouter.pro/v1`. A live key lists 561 models but only ONE
`:free` id, `qwen/qwen3.8-27b:free`, at 256k context — it clears the 200k gate, though the balance gate still blocks it.
The free route is balance-gated, not quota-free: without credit the call returns
`Free model requires Team balance greater than $4.499999.` Published allowance
is 1000 requests/day per account, reset 00:00 UTC, so free requests spend no
money but do spend a request quota.

### Nous Portal verified 28 November 2026

Base `https://inference-api.nousresearch.com/v1`, `:free` suffix. The catalog is
public (`/models` returns 200 without a key) and lists 3 free models:
`tencent/hy4-flash:free` (1,048,576 context), `upstage/solar-mini4:free`
(524,288, but it rejects requests that omit a `tags` field) and
`stepfun/step-3.7-flash:free` (256,000).

A working key answered `hy4-flash:free` with `usage.cost: 0`, so free requests
spend no money. The limits are rolling rate limits, not a daily allowance:
400 requests/min and 16,800/hour, 2,000,000 tokens/min and 84,000,000/hour, all
exposed as `x-ratelimit-*` headers and decrementing per call. Three keys were
tried; two returned `Your API key is invalid, blocked or out of funds`, so a
`/models` 200 proves nothing about a key.
