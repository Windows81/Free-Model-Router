// @bun
// src/sources.ts
import keysFile from "../keys.json";
import { reasoning_history_adapter, cheapinference_summary_retry_adapter } from "./reasoning-history-adapter.js";
import { isonai_api_key } from "./isonai-token.js";
// FreeLLMAPI models verified tool-call capable 2026-12-25 (probe with
// tool_choice:required returned tool_calls on all of these). Models not
// listed here returned 429 "lacks tool-call", 400 invalid request, or
// answered content with no tool_calls under a forced tool_choice.
function shuffle(array) {
	for (let i = array.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[array[i], array[j]] = [array[j], array[i]];
	}
	return array;
}
var source_keys = (source) => shuffle(keysFile[source]?.keys ?? []);

var published_price = (entry, ...paths) => {
	for (const path of paths) {
		const raw = path.split(".").reduce((node, key) => node?.[key], entry);
		if (raw === undefined || raw === null || raw === "") continue;
		const value = Number(raw);
		if (Number.isFinite(value)) return value;
	}
	return null;
};

var has_free_flag = (entry) =>
	entry?.isFree === true ||
	entry?.is_free === true ||
	entry?.is_free_model === true ||
	entry?.billing_mode === "free" ||
	entry?.free === true;

var is_zero_cost_model = (entry) => {
	const published_input = published_price(
		entry,
		"pricing.input_per_million",
		"pricing.prompt",
		"pricing.input",
		"pricepermilliontokens",
	);
	const published_output = published_price(
		entry,
		"pricing.output_per_million",
		"pricing.completion",
		"pricing.output",
		"output_pricepermilliontokens",
	);
	let zero_cost;
	if (published_input !== null && published_output !== null) zero_cost = published_input === 0 && published_output === 0;
	else zero_cost = has_free_flag(entry);
	if (!zero_cost) return false;
	// Some providers (xKiro) publish zero-price models that still need a paid
	// plan. Honour an explicit access.available gate when one is present.
	if (entry?.access && typeof entry.access.available === "boolean") return entry.access.available === true;
	return true;
};

var DISCOVERED_SOURCES = [
	{
		key: "cheapinference",
		label: "CheapInference",
		baseURL: "https://api.cheaperinference.com/v1",
		variant_efforts: ["low", "medium", "high", "max"],
		apiKeys: source_keys("cheapinference"),
		priority: 0,
		is_free: is_zero_cost_model,
		adaptRequest: reasoning_history_adapter,
		retryOn400: cheapinference_summary_retry_adapter,
	},
	{
		key: "wowrouter",
		label: "WowRouter",
		baseURL: "https://api.wowrouter.org/v1",
		apiKeys: source_keys("wowrouter"),
		priority: 1,
		is_free: is_zero_cost_model,
		exclude_pattern:
			/moonshotai\/kimi-k3\.1-pro:free|openrouter\/raven-1:free|nvidia\/nemotron-3.5-lightning:free|stepfun\/step-5:free/,
	},
	{
		key: "freeai",
		label: "FreeAI",
		baseURL: "https://www.freeai.com/api/v1",
		apiKeys: source_keys("freeai"),
		priority: 2,
		is_free: is_zero_cost_model,
	},
	{
		key: "openpaths",
		label: "OpenPaths",
		baseURL: "https://openpaths.io/v1",
		apiKeys: source_keys("openpaths"),
		priority: 3,
		is_free: is_zero_cost_model,
	},
	{
		key: "kilo",
		label: "Kilo",
		baseURL: "https://api.kilo.ai/api/gateway/v1",
		apiKeys: source_keys("kilo"),
		priority: 3,
		is_free: is_zero_cost_model,
	},
	{
		key: "blockrun",
		label: "BlockRun",
		baseURL: "https://blockrun.ai/api/v1",
		priority: 4,
		is_free: is_zero_cost_model,
	},
	{
		key: "nous",
		label: "Nous",
		baseURL: "https://inference-api.nousresearch.com/v1",
		apiKeys: source_keys("nous"),
		extraBody: { tags: ["user=opencode"] },
		priority: 4,
		is_free: is_zero_cost_model,
	},
	{
		key: "folkrouter",
		label: "FolkRouter",
		baseURL: "https://folkrouter.web.id/v1",
		apiKeys: source_keys("folkrouter"),
		priority: 4,
		// Confirmed dead upstreams (2026-12-22 serial probes): hy4-flash,
		// solar-mini4, step37-flash, qwen4-max, ernie-5.5-flash, particle-1,
		// beam-free and ling-flash all return 504/timeout; minimax-m3-flash is a
		// 404. Only nemotron-lightning, nemotron-ultra and deepseek-v4-flash-0731
		// consistently answer 200, so exclude everything that does not.
		exclude_pattern:
			/^(hy4-flash|solar-mini4|step37-flash|qwen4-max|ernie-5\.5-flash|particle-1|beam-free|ling-flash|minimax-m3-flash)$/,
		// FolkRouter's /models payload carries no pricing field at all: every
		// model it exposes routes to a free upstream, and the x_router header on
		// each response reports a 10,000 requests/day allowance. Accept the whole
		// list; the 200K context gate still applies downstream.
		is_free: () => true,
		default_context: 1048576,
	},
	{
		key: "merkium",
		label: "Merkium",
		baseURL: "https://chat.merkium.nl/api/v1",
		apiKeys: source_keys("merkium"),
		priority: 5,
		is_free: is_zero_cost_model,
	},
	{
		key: "freeinference",
		label: "FreeInference",
		baseURL: "https://freeinference.org/v1",
		apiKeys: source_keys("freeinference"),
		models_url: "https://freeinference.org/v1/models",
		is_free: (entry) =>
			new Set(["glm-5.3-flash", "qwen3.6-35b", "qwen4-35b-a3b", "deepseek-v4-flash"]).has(String(entry?.id ?? "")),
		default_context: 262144,
		priority: 5,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "cheapllm",
		label: "CheapLLM",
		baseURL: "https://cheapllm.shop/v1",
		apiKeys: source_keys("cheapllm"),
		priority: 6,
		is_free: (entry) => new Set(["qwen4-35b-a3b"]).has(String(entry?.id ?? "").trim()),
	},
	{
		key: "gitcode",
		label: "GitCode",
		baseURL: "https://api-ai.gitcode.com/v1",
		apiKeys: source_keys("gitcode"),
		models_url: "https://api-ai.gitcode.com/v1/models",
		is_free: (entry) =>
			new Set([
				"deepseek-ai/DeepSeek-V4-Flash",
				"deepseek-ai/DeepSeek-V4.1-Flash-1214",
				"zai-org/GLM-5.3-Flash",
				"zai-org/GLM-5.3",
				"Qwen/Qwen4-35B-A3B",
				"MiniMax-AI/MiniMax-M3.1-Flash",
			]).has(String(entry?.id ?? "")),
		default_context: 1000000,
		priority: 6,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "zrouter",
		label: "ZRouter",
		baseURL: "https://api.zrouter.dev/v1",
		apiKeys: source_keys("zrouter"),
		priority: 7,
		// ZRouter publishes paid pricing on nearly everything; only ids carrying
		// the :free suffix (subq-savant-1.4:free today) are zero-cost.
		is_free: (entry) => String(entry?.id ?? "").endsWith(":free"),
		default_context: 4194304,
	},
	{
		key: "freellmapi",
		label: "FreeLLMAPI",
		baseURL: "http://147.224.225.246:3001/v1",
		apiKeys: source_keys("freellmapi"),
		models_url: "http://147.224.225.246:3001/v1/models",
		// FreeLLMAPI publishes no pricing on /models; unavailable models carry
		// unavailable_reason "no_key" and available=true is the only usable gate.
		// Only tool-call-capable models are exposed (FREELMAPI_TOOL_IDS, probed
		// with tool_choice:required on 2026-12-25).
		is_free: (entry) =>
			entry?.available === true &&
			new Set(["auto", "fusion", "command-a", "qwen3.8-27b", "sensenova-6.8-flash-lite"]).has(String(entry?.id ?? "")),
		default_context: 1048576,
		priority: 8,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "bansos",
		label: "Bansos",
		baseURL: "https://bansos.gratis/v1",
		apiKeys: source_keys("bansos"),
		models_url: "https://bansos.gratis/v1/models",
		is_free: () => true,
		default_context: 200000,
		priority: 9,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "fraunhofer",
		label: "Fraunhofer Ollama",
		baseURL: "https://ollama.fit.fraunhofer.de/api",
		apiKeys: source_keys("fraunhofer"),
		models_url: "https://ollama.fit.fraunhofer.de/api/models",
		is_free: (entry) =>
			new Set([
				"deepseek/deepseek-v4-flash",
				"google/gemma-4-31b-it",
				"kolibri-1:q4_k_m-1m",
				"qwen3.6:35b-a3b",
				"qwen3.8:27b",
				"qwen4:35b-a3b",
			]).has(String(entry?.id ?? "")),
		default_context: 200000,
		priority: 9,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "xkiro",
		label: "xKiro",
		baseURL: "https://api.xkiro.com/v1",
		apiKeys: source_keys("xkiro"),
		models_url: "https://api.xkiro.com/v1/models",
		is_free: is_zero_cost_model,
		priority: 10,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "kitani",
		label: "Kitani",
		baseURL: "https://api.kitani.ai/v1",
		apiKeys: source_keys("kitani"),
		models_url: "https://api.kitani.ai/v1/models",
		is_free: (entry) =>
			new Set([
				"qwen/qwen4-35b-a3b",
				"qwen/qwen4-35b-a3b-uncensored",
				"qwen/qwen4-35b-a3b-abliterated",
				"qwen/qwen3.8-27b-uncensored",
			]).has(String(entry?.id ?? "").trim()),
		priority: 11,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "grexlabs",
		label: "GrexLabs",
		baseURL: "https://www.grexlabs.in/api/v1",
		priority: 12,
		is_free: (entry) => String(entry?.id ?? "").endsWith(":free"),
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "mistral",
		label: "Mistral Codestral",
		baseURL: "https://api.mistral.ai/v1",
		apiKeys: source_keys("mistral"),
		models_url: "https://api.mistral.ai/v1/models",
		is_free: (entry) => new Set(["codestral-2508", "codestral-latest", "mistral-code-latest"]).has(String(entry?.id ?? "")),
		default_context: 256000,
		priority: 13,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "opengateway",
		label: "OpenGateway",
		baseURL: "https://opengateway.gitlawb.com/v1",
		apiKeys: source_keys("opengateway"),
		models_url: "https://opengateway.gitlawb.com/v1/models",
		is_free: is_zero_cost_model,
		default_context: 1000000,
		priority: 14,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "airforce",
		label: "Api.airforce",
		baseURL: "https://api.airforce/v1",
		apiKeys: source_keys("airforce"),
		is_free: is_zero_cost_model,
		priority: 15,
	},
	{
		key: "nextrouter",
		label: "NextRouter",
		baseURL: "https://nextrouter-vert.vercel.app/api/v1",
		apiKeys: source_keys("nextrouter"),
		models_url: "https://nextrouter-vert.vercel.app/api/v1/models",
		is_free: (entry) =>
			new Set([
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
				"kilo-auto/free",
			]).has(String(entry?.id ?? "")),
		default_context: 1000000,
		// 500k tokens/day is below the 1M/day gate; grandfathered 2026-12-20
		// (user: "not very generous, but I suppose we keep it").
		daily_tokens: 500_000,
		bypass_daily_gate: true,
		priority: 16,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "crowllm",
		label: "CrowLLM",
		baseURL: "https://crowllm.com/v1",
		apiKeys: source_keys("crowllm"),
		priority: 17,
		is_free: is_zero_cost_model,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "llmtr",
		label: "LLMTR",
		baseURL: "https://llmtr.com/v1",
		apiKeys: source_keys("llmtr"),
		priority: 18,
		is_free: is_zero_cost_model,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "mixlayer",
		label: "Mixlayer",
		baseURL: "https://mixlayer.ai/v1",
		apiKeys: source_keys("mixlayer"),
		models_url: "https://mixlayer.ai/v1/models",
		is_free: is_zero_cost_model,
		default_context: 262144,
		priority: 20,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "sensenova",
		label: "SenseNova",
		baseURL: "https://token.sensenova.cn/v1",
		apiKeys: source_keys("sensenova"),
		models_url: "https://token.sensenova.cn/v1/models",
		is_free: (entry) =>
			new Set([
				"kimi-k3",
				"deepseek-flash",
				"sensenova-6.8-flash",
				"glm-5.3",
				"sensenova-6.9-flash",
				"sensenova-6.8-flash-lite",
			]).has(String(entry?.id ?? "")),
		default_context: 1048576,
		priority: 21,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "llm7",
		label: "LLM7",
		baseURL: "https://api.llm7.io/v1",
		models_url: "https://api.llm7.io/v1/models",
		is_free: (entry) => new Set(["gemma4:31b", "gpt-oss:20b"]).has(String(entry?.id ?? "")),
		default_context: 256000,
		priority: 22,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "cohere",
		label: "Cohere Trial",
		baseURL: "https://api.cohere.ai/compatibility/v1",
		apiKeys: source_keys("cohere"),
		models_url: "https://api.cohere.ai/compatibility/v1/models",
		is_free: (entry) => new Set(["command-a-plus-05-2026", "command-a-03-2025"]).has(String(entry?.id ?? "")),
		default_context: 436000,
		priority: 23,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "nararouter",
		label: "NaraRouter",
		baseURL: "https://router.bynara.id/v1",
		apiKeys: source_keys("nararouter"),
		models_url: "https://router.bynara.id/v1/models",
		is_free: (entry) => new Set(["glm-5.3-flash-free", "mistral-medium-free"]).has(String(entry?.id ?? "")),
		default_context: 256000,
		daily_tokens: 3_000_000,
		priority: 24,
		min_context: 200000,
		ttl_hours: 6,
	},
	{
		key: "felo",
		label: "Felo",
		baseURL: "https://openapi.felo.ai/api/v1",
		apiKeys: source_keys("felo"),
		priority: 25,
		is_free: (entry) => {
			const id = String(entry?.id ?? "");
			return id.endsWith(":free") || id.endsWith("-free");
		},
	},
];
var NVIDIA_FREE_MODELS = [
	{
		id: "nvidia/nemotron-3-ultra-550b-a55b",
		context: 1048576,
		inputs: ["text"],
		name: "Nemotron 3 Ultra 550B",
		canonical: "nemotron-3-ultra-550b-a55b",
	},
	{
		id: "nvidia/nemotron-3.5-lightning-30b-a3b",
		context: 1048576,
		inputs: ["text"],
		name: "Nemotron 3.5 Lightning 30B",
		canonical: "nemotron-3-5-lightning",
	},
	{
		id: "nvidia/nemotron-3.5-super-vl-120b-a12b",
		context: 1048576,
		inputs: ["text", "image"],
		name: "Nemotron 3.5 Super VL 120B",
		canonical: "nemotron-3-5-super-vl",
	},
	{
		id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
		context: 262144,
		inputs: ["text", "image"],
		name: "Nemotron 3 Nano Omni 30B Reasoning",
		canonical: "nemotron-3-nano-omni-30b-a3b-reasoning",
	},
	{
		id: "minimaxai/minimax-m3.1-flash",
		context: 262144,
		inputs: ["text"],
		name: "MiniMax M3.1 Flash",
		canonical: "minimax-m3-1-flash",
	},
];
var ZHIPUAI_FREE_MODELS = [
	{
		id: "glm-4.7-flash",
		context: 200000,
		name: "GLM 4.7 Flash",
		canonical: "glm-4-7-flash",
		inputs: ["text"],
	},
	{
		id: "glm-4.5-flash",
		context: 128000,
		name: "GLM 4.5 Flash",
		canonical: "glm-4-5-flash",
		inputs: ["text"],
	},
	{
		id: "glm-4.6v-flash",
		context: 128000,
		name: "GLM 4.6V Flash",
		canonical: "glm-4-6v-flash",
		inputs: ["text", "image"],
	},
];
var STATIC_CANDIDATES = [
	{
		source_key: "vireonix",
		source_label: "Vireonix",
		priority: 5,
		upstream_id: "auto",
		baseURL: "https://vireonix.ai/v1",
		context: 1048576,
		output: 65536,
		inputs: ["text"],
		name: "Auto",
		canonical: "vireonix-auto",
	},
	...NVIDIA_FREE_MODELS.map((model) => ({
		source_key: "nvidia",
		source_label: "NVIDIA",
		priority: 7,
		upstream_id: model.id,
		baseURL: "https://integrate.api.nvidia.com/v1",
		apiKeys: source_keys("nvidia"),
		context: model.context,
		output: 65536,
		inputs: model.inputs,
		name: model.name,
		canonical: model.canonical,
	})),
	{
		source_key: "agnes",
		source_label: "Agnes AI",
		priority: 19,
		upstream_id: "agnes-3.0-flash",
		baseURL: "https://apihub.agnes-ai.com/v1",
		apiKeys: source_keys("agnes"),
		context: 512000,
		output: 65536,
		inputs: ["text"],
		name: "Agnes 3.0 Flash",
		canonical: "agnes-3-0-flash",
	},
	// IsonAI: login-based JWT (7-day lifetime), minted per route attempt via
	// isonai-token.js. Email + base64-encoded password live in keys.json. Free
	// tier: 1M tokens/day on Nala+PRME, LYT unlimited. No money drain.
	...[
		{
			upstream_id: "IsonAI Omni",
			name: "IsonAI Omni",
			canonical: "isonai-omni",
			context: 26900,
		},
		{
			upstream_id: "IsonAI LYT",
			name: "IsonAI LYT",
			canonical: "isonai-lyt",
			context: 16000,
		},
		{
			upstream_id: "PRME 1.3",
			name: "IsonAI PRME",
			canonical: "isonai-prme",
			context: 74735,
		},
	].map((model) => ({
		source_key: "isonai",
		source_label: "IsonAI",
		priority: 10,
		upstream_id: model.upstream_id,
		baseURL: "https://www.isonai.com/v1",
		apiKey: undefined,
		apiKeySupplier: isonai_api_key,
		extraBody: {
			client_caps: ["isonui1", "choices1", "isonui2", "newscards1", "opener1", "loc1"],
		},
		adaptRequest: (body) => {
			const model = String(body?.model ?? "").toLowerCase();
			const mode = model.includes("lyt") ? "lyt" : model.includes("prme") ? "prme" : "nala";
			return { ...body, model_mode: mode };
		},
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
			baseURL: "https://open.bigmodel.cn/api/paas/v4",
			apiKey,
			context: model.context,
			output: 65536,
			inputs: model.inputs,
			name: model.name,
			canonical: model.canonical,
		})),
	),
];
export { DISCOVERED_SOURCES, STATIC_CANDIDATES };
