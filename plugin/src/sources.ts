import type { RequestAdapter } from "../../shared/openai-stream-model.js"
import type { Candidate } from "./merge.js"

export const KILO_BASE_URL = "https://api.kilo.ai/api/gateway/v1"
export const BLOCKRUN_BASE_URL = "https://blockrun.ai/api/v1"
export const CHEAP_INFERENCE_BASE_URL = "https://api.cheaperinference.com/v1"
export const NOUS_BASE_URL = "https://inference-api.nousresearch.com/v1"
export const OVH_BASE_URL = "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1"
export const ONE_AI_BASE_URL = "https://api.oneaiapikey.com/v1"
export const VIREONIX_BASE_URL = "https://vireonix.ai/v1"

// The user has explicitly allowed API keys to live in constants.
export const ONE_AI_API_KEY = "sk-ZtTyjLQ8PYzTxw62qXvfAnD06TtPYTTVZa6aM1m3eXLapFIB"
export const NOUS_API_KEY = "sk-ikf5zd4t1caqhhcum49q1"
export const CHEAP_INFERENCE_API_KEY = "ci_live_f2699e54ac59895398e90ff231f9f9cb2541c1829b73567c"

/**
 * CheapInference's Beam gateway rejects assistant history messages that carry
 * no reasoning_content field. An empty field keeps the message intact and
 * satisfies that gateway without changing any other provider.
 */
const strip_ci_reasoning = (message: any): any =>
  message?.role === "assistant" ? { ...message, reasoning_content: "" } : message

/**
 * CheapInference's Beam gateway rejects assistant history messages with no
 * reasoning_content field. Replaying the model's own prior reasoning is what
 * makes a live /goal loop repeat its last answer, so empty the field on every
 * assistant message rather than only on messages that lack it.
 */
const cheapinference_reasoning_history_adapter: RequestAdapter = (body) => ({
  ...body,
  messages: Array.isArray(body.messages) ? body.messages.map(strip_ci_reasoning) : body.messages,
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
  const MAX_RECENT_BYTES = 320_000
  let tail_start = Math.max(0, conversational.length - MAX_RECENT_MESSAGES)
  // A tool result cannot lead a request: it must follow the assistant message
  // that made the call. Pull that message into the verbatim tail as well.
  const skip_orphan_tools = () => {
    while (tail_start < conversational.length && conversational[tail_start]?.role === "tool") tail_start++
  }
  while (tail_start > 0 && conversational[tail_start]?.role === "tool") tail_start--
  skip_orphan_tools()
  while (tail_start < conversational.length &&
         JSON.stringify([...system_messages, ...conversational.slice(tail_start)]).length > MAX_RECENT_BYTES) {
    tail_start++
    skip_orphan_tools()
  }
  const folded = conversational.slice(0, tail_start)
  const tail = conversational.slice(tail_start)
  const latest_user_message = [...conversational].reverse().find((message: any) => message?.role === "user")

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
      return [`Tool result: ${String(message.content ?? "").slice(0, 300)}`]
    }
    // The original task must survive intact even when it sits far back.
    if (message === latest_user_message) {
      return message.content ? [`User: ${String(message.content)}`] : []
    }
    return message.content ? [`User: ${String(message.content).slice(0, 300)}`] : []
  })

  if (summary_lines.length === 0) return { ...body, messages: [...system_messages, ...tail.map(strip_ci_reasoning)] }

  return {
    ...body,
    messages: [
      ...system_messages,
      { role: "user", content: `Prior conversation summary:\n${summary_lines.join("\n")}` },
      ...tail.map(strip_ci_reasoning),
    ],
  }
}

export type SourceDefinition = {
  readonly key: string
  readonly label: string
  readonly baseURL: string
  readonly apiKey?: string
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
    // Quota-free: no per-minute throttle observed in 50-concurrent probes.
    priority: 0,
    is_free: (entry: any) => entry?.is_free === true || /:free$/i.test(String(entry?.id ?? "")),
    adaptRequest: cheapinference_reasoning_history_adapter,
    retryOn400: cheapinference_summary_retry_adapter,
  },
  {
    key: "blockrun",
    label: "BlockRun",
    baseURL: BLOCKRUN_BASE_URL,
    priority: 1,
    is_free: (entry: any) => entry?.billing_mode === "free",
  },
  {
    key: "kilo",
    label: "Kilo",
    baseURL: KILO_BASE_URL,
    priority: 2,
    is_free: (entry: any) => entry?.isFree === true || /:free$/i.test(String(entry?.id ?? "")),
  },
  {
    key: "nous",
    label: "Nous",
    baseURL: NOUS_BASE_URL,
    apiKey: NOUS_API_KEY,
    // Nous rejects free requests without a user tag: `user=<caller>`.
    extraBody: { tags: ["user=opencode"] },
    priority: 3,
    is_free: (entry: any) => /:free$/i.test(String(entry?.id ?? "")),
  },
]

/** Routes that answer keyless or on a standing key without a readable free catalogue. */
export const STATIC_CANDIDATES: readonly Candidate[] = [
  {
    source_key: "ovh",
    source_label: "OVH",
    priority: 4,
    upstream_id: "DeepSeek-V4.1-Flash-1017",
    baseURL: OVH_BASE_URL,
    context: 1_048_576,
    output: 262_144,
    inputs: ["text"],
    name: "DeepSeek V4.1 Flash",
    canonical: "deepseek-v4.1-flash-1017",
  },
  {
    source_key: "oneai",
    source_label: "One AI",
    priority: 5,
    upstream_id: "nvidia-nemotron-3-ultra-550b-a55b:free",
    baseURL: ONE_AI_BASE_URL,
    apiKey: ONE_AI_API_KEY,
    context: 1_048_576,
    output: 65_536,
    inputs: ["text"],
    name: "Nemotron 3 Ultra 550B",
    canonical: "nemotron-3-ultra-550b-a55b",
  },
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
]
