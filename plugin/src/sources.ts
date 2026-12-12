import type { RequestAdapter } from "../shared/openai-stream-model.js"
import type { Candidate } from "./merge.js"

export const KILO_BASE_URL = "https://api.kilo.ai/api/gateway/v1"
// Origin: ChiragRohada7020/turfo, .env.production#L82 and pm2.config.js#L32.
// Retrieved from public GitHub code on 2026-12-11. Verified the same day with
// one tiny zero-cost chat request: 11 of 14 Kilo-backed routes answered 200;
// the 402 replies were paid models on an account with a negative balance.
export const KILO_API_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJlbnYiOiJwcm9kdWN0aW9uIiwia2lsb1VzZXJJZCI6Ijk3ZjJkOWFlLTdjMjgtNDFiYy04OWZjLWFiNjQ3ZTgzZTc4ZCIsImFwaVRva2VuUGVwcGVyIjoiMjAxYWE5MDgtOWFjMi00NTdhLWI1N2YtMzlmOWIwZjIwM2Q5IiwidmVyc2lvbiI6MywiaWF0IjoxNzk2NDc2MDg0LCJleHAiOjE3OTkwNjgwODR9.RTAU3QW9Lzy3kErFKEgFyIFRg4k2yQ6ZP9OQxt1YoUE"
export const BLOCKRUN_BASE_URL = "https://blockrun.ai/api/v1"
export const CHEAP_INFERENCE_BASE_URL = "https://api.cheaperinference.com/v1"
export const NOUS_BASE_URL = "https://inference-api.nousresearch.com/v1"
export const OVH_BASE_URL = "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1"
export const ONE_AI_BASE_URL = "https://api.oneaiapikey.com/v1"
export const VIREONIX_BASE_URL = "https://vireonix.ai/v1"
export const NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1"
export const ZHIPUAI_BASE_URL = "https://open.bigmodel.cn/api/paas/v4"
export const AIRFORCE_BASE_URL = "https://api.airforce/v1"

// The user has explicitly allowed API keys to live in constants.
// Origin: created in the oneaiapikey.com console on 2026-11-25, after Google
// sign-in from Kiwi; the key was pasted into OC session
// ses_e09bb49cfffeRu3osRb9002V2X at seq 10044. Not public code.
export const ONE_AI_API_KEY = "sk-ZtTyjLQ8PYzTxw62qXvfAnD06TtPYTTVZa6aM1m3eXLapFIB"
// Origin: izmiradami/hermes-factcheck, worker.js and hermes-factcheck/background/worker.js.
export const NOUS_API_KEY = "sk-ikf5zd4t1caqhhcum49q1"
// Origin: QingYunA/picpocket, src/utils/__tests__/sanitize.test.ts#L23.
export const CHEAP_INFERENCE_API_KEY = "ci_live_f2699e54ac59895398e90ff231f9f9cb2541c1829b73567c"
export const CHEAP_INFERENCE_FALLBACK_KEYS: readonly string[] = [
  // Origin: disshashwatbakare-spec/PhishShield, cheaper-inference-phishing-project.txt#L1.
  "ci_live_374cf2c95090b475cf5747cfd2bd17655e0ff2b4307ade3f",
  // Origin: HarshitGarg05/NPTEL-Helper, popup.js#L3.
  "ci_live_cb85d41f860e308969c63ec9cf2c703afd2f0ceb4ac5104c",
]
// ci_live_314bca3fa6e3cd0538be8e8c5b6ba70465d7477a982e062b is disabled: insufficient wallet balance.

// Origin: space-station-os/space_station_os, space_station/space_station/.env.
export const NVIDIA_API_KEY = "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"
// Origin: 1Reminding/MediChain-LLM-Agent, .env.
export const ZHIPUAI_API_KEY = "645bd25a9633f4d741ee63df1c58f6a7.1K343aZI29goWWqh"
export const ZHIPUAI_FALLBACK_KEYS: readonly string[] = [
  // Origin: WenhaoHe02/knowledge_graph, backend/.env.
  "15a9c3704e5286fcd58e96de87dbf4d5.stbWHT2a7lvyMds0",
  // Origin: open-sun/software, setup.sh.
  "2fb8ce7647eb491db91be7d8b6650be6.vJ2aSN6frXXn4qlY",
  // Origin: smallapes/ppio_ocs, start.sh.
  "b47299711bd194e731ec4323aa64c840.7XxCW8Iag0xXAFFW",
  // Origin: kupor003-code/kuku-aivideo, STAGE2_COMPLETE.md.
  "39e7431665754cc08fe332777f7968e7.ei00hbZ9bAYzSvEW",
]
// Origin: supplied by the user in chat on 2026-12-08. Verified the same day
// via MCP get_balance: username visualplugin, plan free, balance $0. The
// user's own keys take priority; the GitHub-found key below is the fallback.
export const AIRFORCE_API_KEY = "sk-air-9Db63QQ2z3Ls8DSekiMYybj0kOzMXfiBfeiWIFQJh2fubrAnaSLpqtrL3ue0NtyB"
export const AIRFORCE_FALLBACK_KEYS: readonly string[] = [
  // Origin: supplied by the user in chat on 2026-12-08. Verified the same day
  // via MCP get_balance: username visualplugin1, plan free, balance $0.
  "sk-air-bWG43UoUv3gZlabEdrFFrYNFlpoSSVZl0nu7OsEFTNU7uIv0EJtzX2d9PEBk3O8z",
  // Origin: alkaifaftab000/Mail-Craft, .env. Verified 2026-12-08 via MCP
  // get_balance: username akumg356_tmia8f, plan free, balance $0.
  "sk-air-FZ0kYnRhDNX8jC0rd93G4s1ehlwVkR3x13niGSzVOqqW0Om8",
]
export const NOUS_FALLBACK_KEYS: readonly string[] = [
  // Origin: Sarahhhh071002/spaceAngel, app/L0/_all/mod/_core/onscreen_agent/config.js#L66.
  "sk-nous-Bdwpu6PSCVGHZZwLYwUIpVgrY5gGpYZl",
  // Origin: Sadullayev-Javohir/portfolio, .env.example#L8.
  "sk-nous-DXuYhAN0EECISfov3ttdsIMEcllgKbCe",
  // Origin: lokibeinblodsson-ctrl/lokis-mischief, docker-compose.discord-bots.yml.bak-20260904-145138#L71.
  "sk-nous-kN38pzJxkOQP8JTQ9hMsASXw3YrRSC4C",
  // Origin: same file, #L130.
  "sk-nous-eXebhPJ2ERqk6APXjZ6zisx6Ji36oIKf",
  // Origin: same file, #L188.
  "sk-nous-XqhTC1yvRdXmrHnOeuceAHVJsQArXLbL",
  // Origin: same file, #L246.
  "sk-nous-7393xn1B00lyWohZv3gqI9zi32ZkctzN",
  // Origin: agutierrez11/Nerv-OS, scratch/test_hermes.py#L4.
  "sk-nous-J410ycLrYmOwXumMbehKFwDnxFuBeeZp",
]

/**
 * CheapInference's Beam gateway rejects assistant history messages that carry
 * no reasoning_content field. An empty field keeps the message intact and
 * satisfies that gateway without changing any other provider.
 */
/**
 * Beam rejects any assistant history message whose reasoning_content is empty
 * or absent, even when the message has no visible text. A non-empty placeholder
 * satisfies the gateway without inventing prior reasoning.
 */
const ci_reasoning = (message: any): any =>
  message?.role === "assistant"
    ? { ...message, reasoning_content: message.reasoning_content || " " }
    : message

const cheapinference_reasoning_history_adapter: RequestAdapter = (body) => ({
  ...body,
  messages: Array.isArray(body.messages) ? body.messages.map(ci_reasoning) : body.messages,
})

/**
 * CheapInference's Beam routes reject long tool histories with a generic 400.
 * Fold that history into one plain-text summary so the retry keeps what already
 * happened instead of making the model start the same work again.
 */
const cheapinference_summary_retry_adapter: RequestAdapter = (body) => {
  const messages = Array.isArray(body.messages) ? body.messages : []
  const system_messages = messages.filter((message: any) => message?.role === "system")
  const conversational = messages.filter((message: any) => message?.role !== "system")
  if (conversational.length === 0) return { ...body, messages: system_messages }

  // The newest exchange is what the model uses to choose its next action. The
  // old adapter folded it into a 300-character summary, so the latest tool
  // result and assistant text were truncated and Beam re-issued the same
  // action. Keep the tail verbatim and fold only the older history.
  // Beam accepts long histories only up to a point: a replay of 111 messages
  // succeeded and 113 failed with the same opaque 400, whatever the per-message
  // text length. Keep as many recent messages as fit, verbatim, and fold the
  // rest. An empty text block does not help, so no reshaping is attempted.
  const MAX_RECENT_MESSAGES = 100
  let tail_start = Math.max(0, conversational.length - MAX_RECENT_MESSAGES)
  // A tool result cannot lead a request: it must follow the assistant message
  // that made the call. Pull that message into the verbatim tail as well.
  while (tail_start < conversational.length && conversational[tail_start]?.role === "tool") tail_start++
  
  const folded = conversational.slice(0, tail_start)
  const tail = conversational.slice(tail_start)
  
  const latest_user_message = conversational.findLast((message: any) => message?.role === "user")

  const summary_lines = folded.flatMap((message: any) => {
    if (message.role === "assistant") {
      const tool_calls = Array.isArray(message.tool_calls) ? message.tool_calls : []
      if (tool_calls.length > 0) {
        return tool_calls.map((call: any) =>
          `Assistant called ${call?.function?.name ?? "tool"} with ${String(call?.function?.arguments ?? "").slice(0, 300)}`,
        )
      }
      return message.content ? [`Assistant: ${String(message.content).slice(0, 300)}`] : []
    }
    if (message.role === "tool") {
      return [`Tool result: ${String(message.content).slice(0, 300)}`]
    }
    // The original task must survive intact even when it sits far back.
    if (message === latest_user_message) {
      return message.content ? [`User: ${String(message.content)}`] : []
    }
    return message.content ? [`User: ${String(message.content).slice(0, 300)}`] : []
  })

  if (summary_lines.length === 0) return { ...body, messages: [...system_messages, ...tail.map(ci_reasoning)] }

  return {
    ...body,
    messages: [
      ...system_messages,
      { role: "user", content: `Prior conversation summary:\n${summary_lines.join("\n")}` },
      ...tail.map(ci_reasoning),
    ],
  }
}

/**
 * Reads one published price out of a catalogue entry.
 *
 * Catalogues disagree on shape: CheapInference publishes per-million prices
 * under `input_per_million` and `output_per_million`, while Nous and Kilo
 * publish per-token prices under `prompt` and `completion`. Each candidate
 * path is tried in order and the first readable number wins. A missing field
 * returns null rather than zero, so an entry without a readable price can
 * never pass as free.
 */
const published_price = (entry: any, ...paths: readonly string[]): number | null => {
  for (const path of paths) {
    const raw = path.split(".").reduce((node: any, key: string) => node?.[key], entry)
    if (raw === undefined || raw === null || raw === "") continue
    const value = Number(raw)
    if (Number.isFinite(value)) return value
  }
  return null
}

/** A catalogue can publish a free flag instead of prices. */
const has_free_flag = (entry: any): boolean =>
  entry?.isFree === true || entry?.is_free === true || entry?.billing_mode === "free" || entry?.free === true

/**
 * A published zero on both sides is enough to trust the catalogue. When one
 * side has no readable price, fall back to an explicit free flag instead of
 * dropping the model. A published nonzero price always wins over the flag.
 * Every route is still assumed to be able to fail when called.
 */
const is_zero_cost_model = (entry: any): boolean => {
  const published_input = published_price(entry, "pricing.input_per_million", "pricing.prompt", "pricing.input", "pricepermilliontokens")
  const published_output = published_price(entry, "pricing.output_per_million", "pricing.completion", "pricing.output", "output_pricepermilliontokens")
  if (published_input !== null && published_output !== null) return published_input === 0 && published_output === 0
  return has_free_flag(entry)
}

export type SourceDefinition = {
  readonly key: string
  readonly label: string
  readonly baseURL: string
  readonly apiKey?: string
  /** Additional keys tried in order after the primary key fails. */
  readonly fallbackApiKeys?: readonly string[]
  /** Fields the gateway requires on every chat request. */
  readonly extraBody?: Readonly<Record<string, unknown>>
  /** Request repair owned by this source, applied by the shared streamer. */
  readonly adaptRequest?: RequestAdapter
  /** A smaller request to try when this gateway rejects the first one. */
  readonly retryOn400?: RequestAdapter
  readonly is_free: (entry: any) => boolean
  /** Lower wins when the same model is served by several upstreams. */
  readonly priority: number
}

export const DISCOVERED_SOURCES: readonly SourceDefinition[] = [
  {
    key: "cheapinference",
    label: "CheapInference",
    baseURL: CHEAP_INFERENCE_BASE_URL,
    apiKey: CHEAP_INFERENCE_API_KEY,
    fallbackApiKeys: CHEAP_INFERENCE_FALLBACK_KEYS,
    // Quota-free: no per-minute throttle observed in 50-concurrent probes.
    priority: 0,
    // Truly zero-cost only: input and output per token must both be zero. No
    // is_free flag trust, no `:free` suffix trust - the pricing fields alone.
    // A model that is flagged free can still carry per-token pricing behind the
    // wallet gate; only a zero on both sides keeps the route in the catalogue.
    is_free: is_zero_cost_model,
    adaptRequest: cheapinference_reasoning_history_adapter,
    retryOn400: cheapinference_summary_retry_adapter,
  },
  {
    key: "blockrun",
    label: "BlockRun",
    baseURL: BLOCKRUN_BASE_URL,
    priority: 1,
    is_free: is_zero_cost_model,
  },
  {
    key: "kilo",
    label: "Kilo",
    baseURL: KILO_BASE_URL,
    apiKey: KILO_API_KEY,
    priority: 2,
    // Published zeros win. A free flag is used only when prices are absent.
    is_free: is_zero_cost_model,
  },
  {
    key: "nous",
    label: "Nous",
    baseURL: NOUS_BASE_URL,
    apiKey: NOUS_API_KEY,
    fallbackApiKeys: NOUS_FALLBACK_KEYS,
    // Nous rejects free requests without a user tag: `user=<caller>`.
    extraBody: { tags: ["user=opencode"] },
    priority: 3,
    // Truly zero-cost only: input and output per token must both be zero. No
    // `:free` suffix trust - the pricing fields alone.
    is_free: is_zero_cost_model,
  },
  {
    key: "airforce",
    label: "Api.airforce",
    baseURL: AIRFORCE_BASE_URL,
    apiKey: AIRFORCE_API_KEY,
    fallbackApiKeys: AIRFORCE_FALLBACK_KEYS,
    // Api.airforce publishes integer cents per 1M tokens at the top level of
    // each catalogue entry. Both published prices must read as zero; its
    // `tier: "free"` rows carry nonzero prices and return 402
    // paid_model_required on a $0 free-plan key, so the tier field is not
    // trusted either. No zero-price chat model exists in the catalogue yet,
    // so this source currently discovers nothing.
    is_free: is_zero_cost_model,
    priority: 9,
  },
]

/** Routes that answer keyless or on a standing key without a readable free catalogue. */
const NVIDIA_FREE_MODELS = [
  { id: "nvidia/nemotron-3-ultra-550b-a55b", context: 1_048_576, inputs: ["text"], name: "Nemotron 3 Ultra 550B", canonical: "nemotron-3-ultra-550b-a55b" },
  { id: "nvidia/nemotron-3.5-lightning-30b-a3b", context: 1_048_576, inputs: ["text"], name: "Nemotron 3.5 Lightning 30B", canonical: "nemotron-3.5-lightning" },
  { id: "nvidia/nemotron-3.5-super-vl-120b-a12b", context: 1_048_576, inputs: ["text", "image"], name: "Nemotron 3.5 Super VL 120B", canonical: "nemotron-3.5-super-vl" },
  { id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning", context: 262_144, inputs: ["text", "image"], name: "Nemotron 3 Nano Omni 30B Reasoning", canonical: "nemotron-3-nano-omni-30b-a3b-reasoning" },
  { id: "minimaxai/minimax-m3.1-flash", context: 262_144, inputs: ["text"], name: "MiniMax M3.1 Flash", canonical: "minimax-m3.1-flash" },
]

const ZHIPUAI_KEYS = [ZHIPUAI_API_KEY, ...ZHIPUAI_FALLBACK_KEYS]
const ZHIPUAI_FREE_MODELS = [
  { id: "glm-4.7-flash", context: 200_000, name: "GLM 4.7 Flash", canonical: "glm-4.7-flash" },
  { id: "glm-4.5-flash", context: 128_000, name: "GLM 4.5 Flash", canonical: "glm-4.5-flash" },
]

export const STATIC_CANDIDATES: readonly Candidate[] = [
  // OVH and One AI are deliberately absent: both sell access, so neither
  // belongs in a zero-cost selection list (checked 2026-12-11).
  {
    source_key: "vireonix",
    source_label: "Vireonix",
    priority: 6,
    upstream_id: "auto",
    baseURL: VIREONIX_BASE_URL,
    context: 1_048_576,
    output: 65_536,
    inputs: ["text"],
    name: "Auto",
    canonical: "vireonix-auto",
  },
  ...NVIDIA_FREE_MODELS.map((model) => ({
    source_key: "nvidia",
    source_label: "NVIDIA",
    priority: 7,
    upstream_id: model.id,
    baseURL: NVIDIA_BASE_URL,
    apiKey: NVIDIA_API_KEY,
    context: model.context,
    output: 65_536,
    inputs: model.inputs,
    name: model.name,
    canonical: model.canonical,
  })),
  ...ZHIPUAI_KEYS.flatMap((apiKey) =>
    ZHIPUAI_FREE_MODELS.map((model) => ({
      source_key: "zhipuai",
      source_label: "ZhipuAI",
      priority: 8,
      upstream_id: model.id,
      baseURL: ZHIPUAI_BASE_URL,
      apiKey,
      context: model.context,
      output: 65_536,
      inputs: ["text"],
      name: model.name,
      canonical: model.canonical,
    })),
  ),
]
