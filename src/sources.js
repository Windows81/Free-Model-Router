// @bun
// src/sources.ts
import keysFile from "../keys.json";
import { reasoning_history_adapter } from "./reasoning-history-adapter.js";
import * as codebuff_adapter from "./codebuff-adapter.js";
import { isonai_api_key } from "./isonai-token.js";
var KILO_BASE_URL = "https://api.kilo.ai/api/gateway/v1";
var BLOCKRUN_BASE_URL = "https://blockrun.ai/api/v1";
var CHEAP_INFERENCE_BASE_URL = "https://api.cheaperinference.com/v1";
var FELO_BASE_URL = "https://openapi.felo.ai/api/v1";
var OPENPATHS_BASE_URL = "https://openpaths.io/v1";
var MERKIUM_BASE_URL = "https://chat.merkium.nl/api/v1";
var CHEAPLLM_BASE_URL = "https://cheapllm.shop/v1";
var FREEAI_BASE_URL = "https://www.freeai.com/api/v1";
var ISONAI_BASE_URL = "https://www.isonai.com/v1";
var WOWROUTER_BASE_URL = "https://api.wowrouter.org/v1";
var FOLKROUTER_BASE_URL = "https://folkrouter.web.id/v1";
var ZROUTER_BASE_URL = "https://api.zrouter.dev/v1";
var NOUS_BASE_URL = "https://inference-api.nousresearch.com/v1";
var OVH_BASE_URL = "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1";
var VIREONIX_BASE_URL = "https://vireonix.ai/v1";
var NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";
var ZHIPUAI_BASE_URL = "https://open.bigmodel.cn/api/paas/v4";
var AIRFORCE_BASE_URL = "https://api.airforce/v1";
var GREXLABS_BASE_URL = "https://www.grexlabs.in/api/v1";
var KITANI_BASE_URL = "https://api.kitani.ai/v1";
var KITANI_FREE_IDS = new Set([
  "qwen/qwen4-35b-a3b",
  "qwen/qwen4-35b-a3b-uncensored",
  "qwen/qwen4-35b-a3b-abliterated",
  "qwen/qwen3.8-27b-uncensored"
]);
var CHEAPLLM_FREE_IDS = new Set([
  "qwen4-35b-a3b"
]);
var XKIRO_BASE_URL = "https://api.xkiro.com/v1";
var BANSOS_BASE_URL = "https://bansos.gratis/v1";
var FRAUNHOFER_BASE_URL = "https://ollama.fit.fraunhofer.de/api";
var GITCODE_BASE_URL = "https://api-ai.gitcode.com/v1";
var OPENGATEWAY_BASE_URL = "https://opengateway.gitlawb.com/v1";
var NEXTROUTER_BASE_URL = "https://nextrouter-vert.vercel.app/api/v1";
var NEXTROUTER_FREE_IDS = new Set([
  "deepseek-v4.1-flash-1214-free",
  "glm-5.3-flash-free",
  "nvidia/nemotron-3.5-super-vl:free",
  "nvidia/nemotron-3.5-lightning:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "liquid/lfm-3-1.7b:free",
  "scaledown/toolcall-fast:free",
  "scaledown/toolcall:free",
  "recursive/flint-v1.1:free",
  "~recursive/flint-latest:free",
  "prime-intellect/intellect-4:free",
  "x-preview-f-free",
  "kilo-auto/free"
]);
var GITCODE_FREE_IDS = new Set([
  "deepseek-ai/DeepSeek-V4-Flash",
  "deepseek-ai/DeepSeek-V4.1-Flash-1214",
  "zai-org/GLM-5.3-Flash",
  "zai-org/GLM-5.3",
  "Qwen/Qwen4-35B-A3B",
  "MiniMax-AI/MiniMax-M3.1-Flash"
]);
var MISTRAL_BASE_URL = "https://api.mistral.ai/v1";
var MISTRAL_CODESTRAL_IDS = new Set([
  "codestral-2508",
  "codestral-latest",
  "mistral-code-latest"
]);
var CODEBUFF_BASE_URL = "https://www.codebuff.com/api/v1";
var CROWLLM_BASE_URL = "https://crowllm.com/v1";
var LLMTR_BASE_URL = "https://llmtr.com/v1";
var AGNES_BASE_URL = "https://apihub.agnes-ai.com/v1";
var FREEINFERENCE_BASE_URL = "https://freeinference.org/v1";
var FREELMAPI_BASE_URL = "http://147.224.225.246:3001/v1";
// FreeLLMAPI models verified tool-call capable 2026-12-25 (probe with
// tool_choice:required returned tool_calls on all of these). Models not
// listed here returned 429 "lacks tool-call", 400 invalid request, or
// answered content with no tool_calls under a forced tool_choice.
var FREELMAPI_TOOL_IDS = new Set([
  "auto",
  "fusion",
  "qwen3.8-27b",
  "sensenova-6.8-flash-lite",
  "gpt-oss-120b",
  "gpt-oss-20b",
  "llama-3.3-70b-fp8-fast",
  "llama-4-scout",
  "command-a",
  "mistral-small-3.1-24b",
  "qwen2.5-coder-32b",
  "command-r7b"
]);
var MIXLAYER_BASE_URL = "https://mixlayer.ai/v1";
var NARA_BASE_URL = "https://router.bynara.id/v1";
var SENSENOVA_BASE_URL = "https://token.sensenova.cn/v1";
var LLM7_BASE_URL = "https://api.llm7.io/v1";
var COHERE_BASE_URL = "https://api.cohere.ai/compatibility/v1";
var COHERE_FREE_IDS = new Set(["command-a-plus-05-2026", "command-a-03-2025"]);
var SENSENOVA_FREE_IDS = new Set([
  "kimi-k3",
  "deepseek-flash",
  "sensenova-6.8-flash",
  "glm-5.3",
  "sensenova-6.9-flash",
  "sensenova-6.8-flash-lite"
]);
var LLM7_FREE_IDS = new Set(["gemma4:31b", "gpt-oss:20b"]);
var NARA_FREE_IDS = new Set(["glm-5.3-flash-free", "mistral-medium-free"]);
var FREEINFERENCE_FREE_IDS = new Set([
  "glm-5.3-flash",
  "qwen3.6-35b",
  "qwen4-35b-a3b",
  "deepseek-v4-flash"
]);
var REFLECTION_BASE_URL = "https://api.reflection.ai/openai/v1";
var FRAUNHOFER_CHAT_MODELS = new Set([
  "deepseek/deepseek-v4-flash",
  "google/gemma-4-31b-it",
  "kolibri-1:q4_k_m-1m",
  "qwen3.6:35b-a3b",
  "qwen3.8:27b",
  "qwen4:35b-a3b"
]);
var source_keys = (source) => (keysFile[source]?.keys ?? []).map((entry) => String(entry?.value ?? "")).filter(Boolean);
var first_key = (source) => source_keys(source)[0];
var rest_keys = (source) => source_keys(source).slice(1);
// reasoning_history_adapter is imported from reasoning-history-adapter.js
var isonai_adapt_request = (body) => {
  const model = String(body?.model ?? "").toLowerCase();
  const mode = model.includes("lyt") ? "lyt"
    : model.includes("prme") ? "prme"
    : "nala";
  return { ...body, model_mode: mode };
};
var cheapinference_summary_retry_adapter = (body) => {
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const system_messages = messages.filter((message) => message?.role === "system");
  const conversational = messages.filter((message) => message?.role !== "system");
  if (conversational.length === 0)
    return { ...body, messages: system_messages };
  const MAX_RECENT_MESSAGES = 100;
  let tail_start = Math.max(0, conversational.length - MAX_RECENT_MESSAGES);
  while (tail_start < conversational.length && conversational[tail_start]?.role === "tool")
    tail_start++;
  const folded = conversational.slice(0, tail_start);
  const tail = conversational.slice(tail_start);
  const latest_user_message = conversational.findLast((message) => message?.role === "user");
  const summary_lines = folded.flatMap((message) => {
    if (message.role === "assistant") {
      const tool_calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
      if (tool_calls.length > 0) {
        return tool_calls.map((call) => `Assistant called ${call?.function?.name ?? "tool"} with ${String(call?.function?.arguments ?? "").slice(0, 300)}`);
      }
      return message.content ? [`Assistant: ${String(message.content).slice(0, 300)}`] : [];
    }
    if (message.role === "tool") {
      return [`Tool result: ${String(message.content).slice(0, 300)}`];
    }
    if (message === latest_user_message) {
      return message.content ? [`User: ${String(message.content)}`] : [];
    }
    return message.content ? [`User: ${String(message.content).slice(0, 300)}`] : [];
  });
  if (summary_lines.length === 0)
    return { ...body, messages: [...system_messages, ...tail.map(ci_reasoning)] };
  return {
    ...body,
    messages: [
      ...system_messages,
      { role: "user", content: `Prior conversation summary:
${summary_lines.join(`
`)}` },
      ...tail.map(ci_reasoning)
    ]
  };
};
var published_price = (entry, ...paths) => {
  for (const path of paths) {
    const raw = path.split(".").reduce((node, key) => node?.[key], entry);
    if (raw === undefined || raw === null || raw === "")
      continue;
    const value = Number(raw);
    if (Number.isFinite(value))
      return value;
  }
  return null;
};
var has_free_flag = (entry) => entry?.isFree === true || entry?.is_free === true || entry?.is_free_model === true || entry?.billing_mode === "free" || entry?.free === true;
var is_zero_cost_model = (entry) => {
  const published_input = published_price(entry, "pricing.input_per_million", "pricing.prompt", "pricing.input", "pricepermilliontokens");
  const published_output = published_price(entry, "pricing.output_per_million", "pricing.completion", "pricing.output", "output_pricepermilliontokens");
  let zero_cost;
  if (published_input !== null && published_output !== null)
    zero_cost = published_input === 0 && published_output === 0;
  else
    zero_cost = has_free_flag(entry);
  if (!zero_cost) return false;
  // Some providers (xKiro) publish zero-price models that still need a paid
  // plan. Honour an explicit access.available gate when one is present.
  if (entry?.access && typeof entry.access.available === "boolean")
    return entry.access.available === true;
  return true;
};
var is_felo_free = (entry) => {
  const id = String(entry?.id ?? "");
  return id.endsWith(":free") || id.endsWith("-free");
};
var DISCOVERED_SOURCES = [
  {
    key: "felo",
    label: "Felo",
    baseURL: FELO_BASE_URL,
    apiKey: first_key("felo"),
    fallbackApiKeys: rest_keys("felo"),
    priority: 25,
    is_free: is_felo_free
  },
  {
    key: "openpaths",
    label: "OpenPaths",
    baseURL: OPENPATHS_BASE_URL,
    apiKey: first_key("openpaths"),
    fallbackApiKeys: rest_keys("openpaths"),
    priority: 3,
    is_free: is_zero_cost_model
  },
  {
    key: "merkium",
    label: "Merkium",
    baseURL: MERKIUM_BASE_URL,
    apiKey: first_key("merkium"),
    fallbackApiKeys: rest_keys("merkium"),
    priority: 5,
    is_free: is_zero_cost_model
  },
  {
    key: "freeai",
    label: "FreeAI",
    baseURL: FREEAI_BASE_URL,
    apiKey: first_key("freeai"),
    fallbackApiKeys: rest_keys("freeai"),
    priority: 2,
    is_free: is_zero_cost_model
  },
  {
    key: "wowrouter",
    label: "WowRouter",
    baseURL: WOWROUTER_BASE_URL,
    apiKey: first_key("wowrouter"),
    fallbackApiKeys: rest_keys("wowrouter"),
    priority: 1,
    is_free: is_zero_cost_model,
    exclude_pattern: /moonshotai\/kimi-k3\.1-pro:free|openrouter\/raven-1:free|nvidia\/nemotron-3.5-lightning:free|stepfun\/step-5:free/
  },
  {
    key: "folkrouter",
    label: "FolkRouter",
    baseURL: FOLKROUTER_BASE_URL,
    apiKey: first_key("folkrouter"),
    fallbackApiKeys: rest_keys("folkrouter"),
    priority: 4,
    // Confirmed dead upstreams (2026-12-22 serial probes): hy4-flash,
    // solar-mini4, step37-flash, qwen4-max, ernie-5.5-flash, particle-1,
    // beam-free and ling-flash all return 504/timeout; minimax-m3-flash is a
    // 404. Only nemotron-lightning, nemotron-ultra and deepseek-v4-flash-0731
    // consistently answer 200, so exclude everything that does not.
    exclude_pattern: /^(hy4-flash|solar-mini4|step37-flash|qwen4-max|ernie-5\.5-flash|particle-1|beam-free|ling-flash|minimax-m3-flash)$/,
    // FolkRouter's /models payload carries no pricing field at all: every
    // model it exposes routes to a free upstream, and the x_router header on
    // each response reports a 10,000 requests/day allowance. Accept the whole
    // list; the 200K context gate still applies downstream.
    is_free: () => true,
    default_context: 1048576
  },
  {
    key: "zrouter",
    label: "ZRouter",
    baseURL: ZROUTER_BASE_URL,
    apiKey: first_key("zrouter"),
    fallbackApiKeys: rest_keys("zrouter"),
    priority: 7,
    // ZRouter publishes paid pricing on nearly everything; only ids carrying
    // the :free suffix (subq-savant-1.4:free today) are zero-cost.
    is_free: (entry) => String(entry?.id ?? "").endsWith(":free"),
    default_context: 4194304
  },
  {
    key: "cheapllm",
    label: "CheapLLM",
    baseURL: CHEAPLLM_BASE_URL,
    apiKey: first_key("cheapllm"),
    fallbackApiKeys: rest_keys("cheapllm"),
    priority: 6,
    is_free: (entry) => CHEAPLLM_FREE_IDS.has(String(entry?.id ?? "").trim())
  },
  {
    key: "cheapinference",
    label: "CheapInference",
    baseURL: CHEAP_INFERENCE_BASE_URL,
    variant_efforts: ["low", "medium", "high", "max"],
    apiKey: first_key("cheapinference"),
    fallbackApiKeys: rest_keys("cheapinference"),
    priority: 0,
    is_free: is_zero_cost_model,
    adaptRequest: reasoning_history_adapter,
    retryOn400: cheapinference_summary_retry_adapter
  },
  {
    key: "blockrun",
    label: "BlockRun",
    baseURL: BLOCKRUN_BASE_URL,
    priority: 4,
    is_free: is_zero_cost_model
  },
  {
    key: "kilo",
    label: "Kilo",
    baseURL: KILO_BASE_URL,
    apiKey: first_key("kilo"),
    priority: 3,
    is_free: is_zero_cost_model
  },
  {
    key: "nous",
    label: "Nous",
    baseURL: NOUS_BASE_URL,
    apiKey: first_key("nous"),
    fallbackApiKeys: rest_keys("nous"),
    extraBody: { tags: ["user=opencode"] },
    priority: 4,
    is_free: is_zero_cost_model
  },
  {
    key: "airforce",
    label: "Api.airforce",
    baseURL: AIRFORCE_BASE_URL,
    apiKey: first_key("airforce"),
    fallbackApiKeys: rest_keys("airforce"),
    is_free: is_zero_cost_model,
    priority: 15
  },
  {
    key: "grexlabs",
    label: "GrexLabs",
    baseURL: GREXLABS_BASE_URL,
    priority: 12,
    is_free: (entry) => String(entry?.id ?? "").endsWith(":free"),
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "kitani",
    label: "Kitani",
    baseURL: KITANI_BASE_URL,
    apiKey: first_key("kitani"),
    fallbackApiKeys: rest_keys("kitani"),
    models_url: "https://api.kitani.ai/v1/models",
    is_free: (entry) => KITANI_FREE_IDS.has(String(entry?.id ?? "").trim()),
    priority: 11,
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "xkiro",
    label: "xKiro",
    baseURL: XKIRO_BASE_URL,
    apiKey: first_key("xkiro"),
    fallbackApiKeys: rest_keys("xkiro"),
    models_url: "https://api.xkiro.com/v1/models",
    is_free: is_zero_cost_model,
    priority: 10,
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "bansos",
    label: "Bansos",
    baseURL: BANSOS_BASE_URL,
    apiKey: first_key("bansos"),
    fallbackApiKeys: rest_keys("bansos"),
    models_url: "https://bansos.gratis/v1/models",
    is_free: () => true,
    default_context: 200000,
    priority: 9,
    min_context: 200000,
    ttl_hours: 6
  },

  {
    key: "fraunhofer",
    label: "Fraunhofer Ollama",
    baseURL: FRAUNHOFER_BASE_URL,
    apiKey: first_key("fraunhofer"),
    fallbackApiKeys: rest_keys("fraunhofer"),
    models_url: "https://ollama.fit.fraunhofer.de/api/models",
    is_free: (entry) => FRAUNHOFER_CHAT_MODELS.has(String(entry?.id ?? "")),
    default_context: 200000,
    priority: 9,
    min_context: 200000,
    ttl_hours: 6
  },

  {
    key: "gitcode",
    label: "GitCode",
    baseURL: GITCODE_BASE_URL,
    apiKey: first_key("gitcode"),
    fallbackApiKeys: rest_keys("gitcode"),
    models_url: "https://api-ai.gitcode.com/v1/models",
    is_free: (entry) => GITCODE_FREE_IDS.has(String(entry?.id ?? "")),
    default_context: 1000000,
    priority: 6,
    min_context: 200000,
    ttl_hours: 6
  },

  {
    key: "mistral",
    label: "Mistral Codestral",
    baseURL: MISTRAL_BASE_URL,
    apiKey: first_key("mistral"),
    fallbackApiKeys: rest_keys("mistral"),
    models_url: "https://api.mistral.ai/v1/models",
    is_free: (entry) => MISTRAL_CODESTRAL_IDS.has(String(entry?.id ?? "")),
    default_context: 256000,
    priority: 13,
    min_context: 200000,
    ttl_hours: 6
  },

  {
    key: "opengateway",
    label: "OpenGateway",
    baseURL: OPENGATEWAY_BASE_URL,
    apiKey: first_key("opengateway"),
    fallbackApiKeys: rest_keys("opengateway"),
    models_url: "https://opengateway.gitlawb.com/v1/models",
    is_free: is_zero_cost_model,
    default_context: 1000000,
    priority: 14,
    min_context: 200000,
    ttl_hours: 6
  },

  {
    key: "nextrouter",
    label: "NextRouter",
    baseURL: NEXTROUTER_BASE_URL,
    apiKey: first_key("nextrouter"),
    fallbackApiKeys: rest_keys("nextrouter"),
    models_url: "https://nextrouter-vert.vercel.app/api/v1/models",
    is_free: (entry) => NEXTROUTER_FREE_IDS.has(String(entry?.id ?? "")),
    default_context: 1000000,
    // 500k tokens/day is below the 1M/day gate; grandfathered 2026-12-20
    // (user: "not very generous, but I suppose we keep it").
    daily_tokens: 500_000,
    bypass_daily_gate: true,
    priority: 16,
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "crowllm",
    label: "CrowLLM",
    baseURL: CROWLLM_BASE_URL,
    apiKey: first_key("crowllm"),
    priority: 17,
    is_free: is_zero_cost_model,
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "llmtr",
    label: "LLMTR",
    baseURL: LLMTR_BASE_URL,
    apiKey: first_key("llmtr"),
    priority: 18,
    is_free: is_zero_cost_model,
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "freeinference",
    label: "FreeInference",
    baseURL: FREEINFERENCE_BASE_URL,
    apiKey: first_key("freeinference"),
    models_url: "https://freeinference.org/v1/models",
    is_free: (entry) => FREEINFERENCE_FREE_IDS.has(String(entry?.id ?? "")),
    default_context: 262144,
    priority: 5,
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "freellmapi",
    label: "FreeLLMAPI",
    baseURL: FREELMAPI_BASE_URL,
    apiKey: first_key("freellmapi"),
    fallbackApiKeys: rest_keys("freellmapi"),
    models_url: "http://147.224.225.246:3001/v1/models",
    // FreeLLMAPI publishes no pricing on /models; unavailable models carry
    // unavailable_reason "no_key" and available=true is the only usable gate.
    // Only tool-call-capable models are exposed (FREELMAPI_TOOL_IDS, probed
    // with tool_choice:required on 2026-12-25).
    is_free: (entry) => entry?.available === true && FREELMAPI_TOOL_IDS.has(String(entry?.id ?? "")),
    default_context: 1048576,
    priority: 8,
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "mixlayer",
    label: "Mixlayer",
    baseURL: MIXLAYER_BASE_URL,
    apiKey: first_key("mixlayer"),
    fallbackApiKeys: rest_keys("mixlayer"),
    models_url: "https://mixlayer.ai/v1/models",
    is_free: is_zero_cost_model,
    default_context: 262144,
    priority: 20,
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "sensenova",
    label: "SenseNova",
    baseURL: SENSENOVA_BASE_URL,
    apiKey: first_key("sensenova"),
    fallbackApiKeys: rest_keys("sensenova"),
    models_url: "https://token.sensenova.cn/v1/models",
    is_free: (entry) => SENSENOVA_FREE_IDS.has(String(entry?.id ?? "")),
    default_context: 1048576,
    priority: 21,
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "llm7",
    label: "LLM7",
    baseURL: LLM7_BASE_URL,
    models_url: "https://api.llm7.io/v1/models",
    is_free: (entry) => LLM7_FREE_IDS.has(String(entry?.id ?? "")),
    default_context: 256000,
    priority: 22,
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "cohere",
    label: "Cohere Trial",
    baseURL: COHERE_BASE_URL,
    apiKey: first_key("cohere"),
    models_url: "https://api.cohere.ai/compatibility/v1/models",
    is_free: (entry) => COHERE_FREE_IDS.has(String(entry?.id ?? "")),
    default_context: 436000,
    priority: 23,
    min_context: 200000,
    ttl_hours: 6
  },
  {
    key: "nararouter",
    label: "NaraRouter",
    baseURL: NARA_BASE_URL,
    apiKey: first_key("nararouter"),
    models_url: "https://router.bynara.id/v1/models",
    is_free: (entry) => NARA_FREE_IDS.has(String(entry?.id ?? "")),
    default_context: 256000,
    daily_tokens: 3_000_000,
    priority: 24,
    min_context: 200000,
    ttl_hours: 6
  },];
var NVIDIA_FREE_MODELS = [
  { id: "nvidia/nemotron-3-ultra-550b-a55b", context: 1048576, inputs: ["text"], name: "Nemotron 3 Ultra 550B", canonical: "nemotron-3-ultra-550b-a55b" },
  { id: "nvidia/nemotron-3.5-lightning-30b-a3b", context: 1048576, inputs: ["text"], name: "Nemotron 3.5 Lightning 30B", canonical: "nemotron-3-5-lightning" },
  { id: "nvidia/nemotron-3.5-super-vl-120b-a12b", context: 1048576, inputs: ["text", "image"], name: "Nemotron 3.5 Super VL 120B", canonical: "nemotron-3-5-super-vl" },
  { id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning", context: 262144, inputs: ["text", "image"], name: "Nemotron 3 Nano Omni 30B Reasoning", canonical: "nemotron-3-nano-omni-30b-a3b-reasoning" },
  { id: "minimaxai/minimax-m3.1-flash", context: 262144, inputs: ["text"], name: "MiniMax M3.1 Flash", canonical: "minimax-m3-1-flash" }
];
var ZHIPUAI_FREE_MODELS = [
  { id: "glm-4.7-flash", context: 200000, name: "GLM 4.7 Flash", canonical: "glm-4-7-flash", inputs: ["text"] },
  { id: "glm-4.5-flash", context: 128000, name: "GLM 4.5 Flash", canonical: "glm-4-5-flash", inputs: ["text"] },
  { id: "glm-4.6v-flash", context: 128000, name: "GLM 4.6V Flash", canonical: "glm-4-6v-flash", inputs: ["text", "image"] }
];
var STATIC_CANDIDATES = [
  {
    source_key: "vireonix",
    source_label: "Vireonix",
    priority: 5,
    upstream_id: "auto",
    baseURL: VIREONIX_BASE_URL,
    context: 1048576,
    output: 65536,
    inputs: ["text"],
    name: "Auto",
    canonical: "vireonix-auto"
  },
  ...NVIDIA_FREE_MODELS.map((model) => ({
    source_key: "nvidia",
    source_label: "NVIDIA",
    priority: 7,
    upstream_id: model.id,
    baseURL: NVIDIA_BASE_URL,
    apiKey: first_key("nvidia"),
    context: model.context,
    output: 65536,
    inputs: model.inputs,
    name: model.name,
    canonical: model.canonical
  })),
  ...["deepseek/deepseek-v4-pro", "deepseek/deepseek-v4-flash", "minimax/minimax-m3", "openai/gpt-5.6-luna", "mimo/mimo-v2.5", "z-ai/glm-5.2", "poolside/laguna-s-2.1", "openrouter/poolside/laguna-s-2.1", "inclusionai/ling-3.0-flash:free", "crof/greg-2-ultra", "crof/greg-2-super", "anthropic/claude-fable-5", "google/gemini-2.5-flash-lite", "google/gemini-3.1-flash-lite", "google/gemini-3.5-flash-lite"].map((mid) => ({
    source_key: "codebuff",
    source_label: "Codebuff",
    priority: 16,
    upstream_id: mid,
    baseURL: CODEBUFF_BASE_URL,
    apiKey: first_key("codebuff"),
    context: 200000,
    output: 65536,
    inputs: ["text"],
    name: mid,
    canonical: mid,
    adaptRequest: codebuff_adapter.adaptRequest,
    onDispose: codebuff_adapter.releaseCurrent,
    headers: codebuff_adapter.headers,
  })),
  {
    source_key: "agnes",
    source_label: "Agnes AI",
    priority: 19,
    upstream_id: "agnes-3.0-flash",
    baseURL: AGNES_BASE_URL,
    apiKey: first_key("agnes"),
    fallbackApiKeys: rest_keys("agnes"),
    context: 512000,
    output: 65536,
    inputs: ["text"],
    name: "Agnes 3.0 Flash",
    canonical: "agnes-3-0-flash"
  },
  // IsonAI: login-based JWT (7-day lifetime), minted per route attempt via
  // isonai-token.js. Email + base64-encoded password live in keys.json. Free
  // tier: 1M tokens/day on Nala+PRME, LYT unlimited. No money drain.
  ...[
    { upstream_id: "IsonAI Omni", name: "IsonAI Omni", canonical: "isonai-omni", context: 26900 },
    { upstream_id: "IsonAI LYT", name: "IsonAI LYT", canonical: "isonai-lyt", context: 16000 },
    { upstream_id: "PRME 1.3", name: "IsonAI PRME", canonical: "isonai-prme", context: 74735 },
  ].map((model) => ({
    source_key: "isonai",
    source_label: "IsonAI",
    priority: 10,
    upstream_id: model.upstream_id,
    baseURL: ISONAI_BASE_URL,
    apiKey: undefined,
    apiKeySupplier: isonai_api_key,
    extraBody: { client_caps: ["isonui1", "choices1", "isonui2", "newscards1", "opener1", "loc1"] },
    adaptRequest: isonai_adapt_request,
    context: model.context,
    output: 65536,
    inputs: ["text"],
    name: model.name,
    canonical: model.canonical,
  })),
  // Z.ai free tier: GLM-4.7-Flash (200K) and GLM-4.5/4.6V-Flash (128K) are
  // billed $0 for input/cached/output on both open.bigmodel.cn and api.z.ai.
  // The free models fall below the 200K discovery gate for the 128K pair, so
  // they enter as static candidates (bypassing the gate) with five leaked keys
  // in the fallback chain. Verified 2026-12-22: glm-4.5-flash and glm-4.7-flash
  // return 200 at ~0.8s TTFT with prompt cache hits on four of the five keys.
  ...ZHIPUAI_FREE_MODELS.flatMap((model) =>
    // One candidate per key, like discovered sources: static candidates only
    // read apiKey, so fallbackApiKeys would never rotate. Five keys in the
    // ledger, so five routes per model, reordered by key health at runtime.
    source_keys("zhipuai").map((apiKey) => ({
      source_key: "zhipuai",
      source_label: "Z.ai",
      priority: 6,
      upstream_id: model.id,
      baseURL: ZHIPUAI_BASE_URL,
      apiKey,
      context: model.context,
      output: 65536,
      inputs: model.inputs,
      name: model.name,
      canonical: model.canonical
    }))
  )
];
codebuff_adapter.configure(first_key("codebuff"), "3bb1a503-e66c-4120-af28-282b132d5619");
export {
  AIRFORCE_BASE_URL,
  BANSOS_BASE_URL,
  CODEBUFF_BASE_URL,
  BLOCKRUN_BASE_URL,
  CHEAP_INFERENCE_BASE_URL,
  DISCOVERED_SOURCES,
  KILO_BASE_URL,
  NARA_BASE_URL,
  NOUS_BASE_URL,
  GREXLABS_BASE_URL,
  NVIDIA_BASE_URL,
  FELO_BASE_URL,
  FREEAI_BASE_URL,
  FREELMAPI_BASE_URL,
  ISONAI_BASE_URL,
  OPENPATHS_BASE_URL,
  MERKIUM_BASE_URL,
  CHEAPLLM_BASE_URL,
  WOWROUTER_BASE_URL,
  OVH_BASE_URL,
  STATIC_CANDIDATES,
  VIREONIX_BASE_URL,
  XKIRO_BASE_URL,
  ZHIPUAI_BASE_URL
};
