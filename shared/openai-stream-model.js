// Converted from TypeScript to plain JS (types erased).
import { appendFileSync } from "node:fs";
import { mark_key_failure, mark_key_success } from "./key-health.js";
const serialize_tool_arguments = (input) => {
    if (typeof input === "string") {
        try {
            JSON.parse(input);
            return input;
        }
        catch {
            return JSON.stringify(input);
        }
    }
    return JSON.stringify(input ?? {});
};
const tool_output_to_string = (output) => {
    if (!output)
        return "";
    switch (output.type) {
        case "text":
        case "error-text":
            return String(output.value ?? "");
        case "execution-denied":
            return String(output.reason ?? "Tool call execution denied.");
        case "json":
        case "error-json":
        case "content":
            return JSON.stringify(output.value ?? null);
        default:
            return String(output.value ?? output.text ?? "");
    }
};
const openai_messages = (prompt) => prompt.flatMap((message) => {
    if (message.role === "system")
        return [{ role: "system", content: message.content }];
    if (message.role === "tool") {
        return message.content.map((part) => ({
            role: "tool",
            tool_call_id: part.toolCallId,
            content: tool_output_to_string(part.output),
        }));
    }
    let text = "";
    let reasoning = "";
    const tool_calls = [];
    const content_parts = [];
    for (const part of message.content) {
        if (part.type === "text") {
            text += part.text;
            content_parts.push({ type: "text", text: part.text });
        }
        else if (part.type === "reasoning") {
            reasoning += part.text;
        }
        else if (part.type === "image") {
            const image_url = part.image instanceof URL ? part.image.toString() : String(part.image ?? "");
            if (image_url)
                content_parts.push({ type: "image_url", image_url: { url: image_url } });
        }
        else if (part.type === "file" && String(part.mediaType ?? "").startsWith("image/")) {
            // OpenCode attaches screenshots as file parts, not image parts.
            const data = part.data;
            let image_url = "";
            if (data instanceof URL)
                image_url = data.toString();
            else if (typeof data === "string") {
                image_url =
                    data.startsWith("data:") || /^https?:\/\//.test(data)
                        ? data
                        : `data:${part.mediaType};base64,${data}`;
            }
            else if (data instanceof Uint8Array) {
                image_url = `data:${part.mediaType};base64,${Buffer.from(data).toString("base64")}`;
            }
            if (image_url)
                content_parts.push({ type: "image_url", image_url: { url: image_url } });
        }
        else if (message.role === "assistant" && part.type === "tool-call") {
            tool_calls.push({
                id: part.toolCallId,
                type: "function",
                function: { name: part.toolName, arguments: serialize_tool_arguments(part.input) },
            });
        }
    }
    if (message.role === "assistant") {
        const outgoing = { role: "assistant", content: tool_calls.length ? (text || null) : text };
        if (reasoning)
            outgoing.reasoning_content = reasoning;
        if (tool_calls.length)
            outgoing.tool_calls = tool_calls;
        return [outgoing];
    }
    const has_media = content_parts.some((part) => part.type !== "text");
    return [{ role: "user", content: has_media ? content_parts : text }];
});
/**
 * Reasoning models can think for hours while still emitting tokens, so the
 * only limit is silence: a dead route aborts, a thinking one keeps running.
 */
const STREAM_STALL_MS = 120_000;
/** Env-gated debug probe. Set FREE_MODELS_TRACE_TIMING=/tmp/... to log. */
export const trace_timing = (event, extra = {}) => {
    try {
        const { appendFileSync } = require("node:fs");
        appendFileSync("/tmp/opencode/oc_trace.jsonl", JSON.stringify({ at: Date.now(), event, ...extra }) + "\n");
    }
    catch { }
};
const open_upstream_stream = async (upstream, body, signal) => {
    let headers = {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0",
    };
    const session_id = process.env.OPENCODE_SESSION_ID;
    if (session_id)
        headers["x-ci-prompt-cache-session"] = session_id;
    if (upstream.apiKey)
        headers.Authorization = `Bearer ${upstream.apiKey}`;
    const controller = new AbortController();
    let stall_timer;
    const arm_stall = () => {
        clearTimeout(stall_timer);
        stall_timer = setTimeout(() => controller.abort(new Error(`${upstream.label}: no stream data for ${STREAM_STALL_MS / 1000}s`)), STREAM_STALL_MS);
    };
    arm_stall();
    const forward_abort = () => controller.abort(signal?.reason);
    if (signal) {
        if (signal.aborted)
            forward_abort();
        else
            signal.addEventListener("abort", forward_abort, { once: true });
    }
    const dispose = () => {
        clearTimeout(stall_timer);
        signal?.removeEventListener("abort", forward_abort);
        try {
            upstream.onDispose?.();
        }
        catch { }
    };
    const attempt_started = Date.now();
    trace_timing("plugin_stream_start", { label: upstream.label, model: upstream.modelID });
    let response;
    const perform_request = async (request_body) => {
        trace_timing("fetch_sent", { label: upstream.label });
        return fetch(`${upstream.baseURL}/chat/completions`, {
            method: "POST",
            headers,
            body: JSON.stringify({
                ...request_body,
                ...(upstream.extraBody ?? {}),
                // Each route caps output differently; never ask for more than it allows.
                max_tokens: Math.max(1, Math.min(request_body.max_tokens ?? upstream.maxOutputTokens, upstream.maxOutputTokens)),
                model: upstream.modelID,
                stream: true,
            }),
            signal: controller.signal,
        });
    };
    try {
        const outbound_body = upstream.adaptRequest ? await upstream.adaptRequest(body) : body;
        const resolved_headers = typeof upstream.headers === "function" ? upstream.headers() : upstream.headers;
        if (resolved_headers)
            Object.assign(headers, resolved_headers);
        response = await perform_request(outbound_body);
        if (response.status === 400 && upstream.retryOn400) {
            response = await perform_request(await upstream.retryOn400(outbound_body));
        }
    }
    catch (error) {
        dispose();
        throw error;
    }
    trace_timing("fetch_headers", { label: upstream.label, status: response.status });
    if (!response.ok) {
        const error_body = await response.text();
        trace_timing("fetch_failed", { label: upstream.label, status: response.status, body: error_body.slice(0, 200) });
        dispose();
        throw new Error(`${upstream.label}:${response.status} ${error_body.slice(0, 300)}`);
    }
    if (!response.body) {
        dispose();
        throw new Error(`${upstream.label}: empty response body`);
    }
    return { response, on_chunk: arm_stall, dispose };
};
async function* sse_chunks(guard) {
    const reader = guard.response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
        while (true) {
            const { done, value } = await reader.read();
            guard.on_chunk();
            if (done)
                break;
            buffer += decoder.decode(value, { stream: true });
            let line_end = buffer.indexOf("\n");
            while (line_end !== -1) {
                const raw_line = buffer.slice(0, line_end).replace(/\r$/, "");
                buffer = buffer.slice(line_end + 1);
                line_end = buffer.indexOf("\n");
                if (!raw_line.startsWith("data:"))
                    continue;
                const payload = raw_line.slice(5).trim();
                if (!payload || payload === "[DONE]")
                    continue;
                try {
                    yield JSON.parse(payload);
                }
                catch {
                    continue;
                }
            }
        }
    }
    finally {
        guard.dispose();
        try {
            await reader.cancel();
        }
        catch {
            // the stream is already closed
        }
    }
}
const finish_reason_to_unified = (finish_reason) => finish_reason === "tool_calls" || finish_reason === "tool-call" ? "tool-calls" : (finish_reason ?? "stop");
export const create_openai_stream_model = (config) => class {
    modelId;
    specificationVersion = "v3";
    provider = config.provider;
    supportedUrls = {};
    constructor(modelId) {
        this.modelId = modelId;
    }
    async doGenerate(options) {
        const { stream } = await this.doStream(options);
        const reader = stream.getReader();
        let reply_text = "";
        let reasoning_text = "";
        const tool_calls = [];
        let finish_part;
        while (true) {
            const next = await reader.read();
            if (next.done)
                break;
            const part = next.value;
            if (part.type === "text-delta")
                reply_text += part.delta;
            else if (part.type === "reasoning-delta")
                reasoning_text += part.delta;
            else if (part.type === "tool-call")
                tool_calls.push(part);
            else if (part.type === "finish")
                finish_part = part;
        }
        const content = [];
        if (reasoning_text)
            content.push({ type: "reasoning", text: reasoning_text });
        if (reply_text)
            content.push({ type: "text", text: reply_text });
        for (const call of tool_calls) {
            content.push({ type: "tool-call", toolCallId: call.toolCallId, toolName: call.toolName, input: call.input });
        }
        return {
            content,
            finishReason: finish_part?.finishReason ?? "stop",
            usage: finish_part?.usage,
            warnings: [],
        };
    }
    async doStream(options) {
        if (process.env.FREE_MODELS_TRACE_PROMPT) {
            appendFileSync(process.env.FREE_MODELS_TRACE_PROMPT, JSON.stringify({
                at: new Date().toISOString(),
                model: this.modelId,
                prompt: options.prompt.map((message) => ({
                    role: message.role,
                    parts: (Array.isArray(message.content) ? message.content : []).map((part) => ({
                        type: part.type,
                        toolName: part.toolName,
                        toolInput: part.type === "tool-call" ? String(part.input).slice(0, 120) : undefined,
                        mediaType: part.mediaType,
                        hasImage: Boolean(part.image),
                        imageKind: part.image instanceof URL ? "url" : typeof part.image,
                        keys: Object.keys(part),
                    })),
                })),
            }) + "\n");
        }
const session_id = process.env.OPENCODE_SESSION_ID;
        const request_body = {
            messages: openai_messages(options.prompt),
            max_tokens: Math.max(1, options.maxOutputTokens ?? 8192),
            temperature: options.temperature,
            top_p: options.topP,
            ...(session_id ? { prompt_cache_key: session_id } : {}),
        };
        const reasoning_effort = options.providerOptions?.[config.provider]?.reasoningEffort;
        if (typeof reasoning_effort === "string")
            request_body.reasoning_effort = reasoning_effort;
        if (options.tools?.length) {
            request_body.tools = options.tools.map((tool) => ({
                type: "function",
                function: { name: tool.name, description: tool.description ?? "", parameters: tool.inputSchema },
            }));
        }
        const upstream_routes = config.routes_for_model(this.modelId);
        const stream = new ReadableStream({
            async start(controller) {
                controller.enqueue({ type: "stream-start", warnings: [] });
                const failures = [];
                let finished_a_route = false;
                for (const upstream of upstream_routes) {
                    // Short-lived keys (Reflection playground JWTs) are minted per
                    // route attempt, not frozen into the catalog at startup.
                    let route = upstream;
                    if (typeof upstream.apiKeySupplier === "function") {
                        try {
                            route = { ...upstream, apiKey: await upstream.apiKeySupplier() };
                        }
                        catch (error) {
                            mark_key_failure(undefined);
                            failures.push(error instanceof Error ? error.message : String(error));
                            continue;
                        }
                    }
                    let use_summary = false;
                    while (true) {
                        const current_body = use_summary && route.retryOn400 ? route.retryOn400(request_body) : request_body;
                        let guard;
                        try {
                            guard = await open_upstream_stream(route, current_body, options.abortSignal);
                        }
                        catch (error) {
                            mark_key_failure(route.apiKey);
                            failures.push(error instanceof Error ? error.message : String(error));
                            break;
                        }
                        const text_id = "text-0";
                        const reasoning_id = "reasoning-0";
                        let text_started = false;
                        let reasoning_started = false;
                        let finish_reason;
                        let usage;
                        let emitted_anything = false;
                        const tool_calls = new Map();
                        let midstream_error;
                        try {
                            let first_chunk_seen = false;
                            for await (const chunk of sse_chunks(guard)) {
                                if (!first_chunk_seen) {
                                    first_chunk_seen = true;
                                    trace_timing("first_chunk", { label: route.label });
                                }
                                if (chunk?.error)
                                    throw new Error(String(chunk.error.message ?? "upstream stream error"));
                                if (chunk?.usage)
                                    usage = chunk.usage;
                                const choice = chunk?.choices?.[0];
                                if (!choice)
                                    continue;
                                if (choice.finish_reason)
                                    finish_reason = choice.finish_reason;
                                const delta = choice.delta ?? {};
                                const reasoning_piece = delta.reasoning_content ?? delta.reasoning;
                                if (typeof reasoning_piece === "string" && reasoning_piece.length > 0) {
                                    if (!reasoning_started) {
                                        controller.enqueue({ type: "reasoning-start", id: reasoning_id });
                                        reasoning_started = true;
                                    }
                                    controller.enqueue({ type: "reasoning-delta", id: reasoning_id, delta: reasoning_piece });
                                    emitted_anything = true;
                                }
                                if (typeof delta.content === "string" && delta.content.length > 0) {
                                    if (!text_started) {
                                        controller.enqueue({ type: "text-start", id: text_id });
                                        text_started = true;
                                    }
                                    controller.enqueue({ type: "text-delta", id: text_id, delta: delta.content });
                                    emitted_anything = true;
                                }
                                for (const call of delta.tool_calls ?? []) {
                                    const index = typeof call.index === "number" ? call.index : 0;
                                    const existing = tool_calls.get(index) ?? { id: "", name: "", arguments: "" };
                                    if (call.id)
                                        existing.id = call.id;
                                    if (call.function?.name)
                                        existing.name += call.function.name;
                                    if (call.function?.arguments)
                                        existing.arguments += call.function.arguments;
                                    tool_calls.set(index, existing);
                                    emitted_anything = true;
                                }
                            }
                        }
                        catch (error) {
                            midstream_error = error;
                        }
                        if (midstream_error && !emitted_anything && !use_summary && route.retryOn400) {
                            use_summary = true;
                            continue;
                        }
                        if (midstream_error && !emitted_anything) {
                            mark_key_failure(route.apiKey);
                            failures.push(midstream_error instanceof Error ? midstream_error.message : String(midstream_error));
                            break;
                        }
                        if (reasoning_started)
                            controller.enqueue({ type: "reasoning-end", id: reasoning_id });
                        if (text_started)
                            controller.enqueue({ type: "text-end", id: text_id });
                        const ordered_tool_calls = [...tool_calls.entries()].sort((left, right) => left[0] - right[0]);
                        for (const [index, call] of ordered_tool_calls) {
                            controller.enqueue({
                                type: "tool-call",
                                toolCallId: call.id || `${config.provider}_call_${index}`,
                                toolName: call.name,
                                input: call.arguments || "{}",
                            });
                        }
                        controller.enqueue({
                            type: "finish",
                            finishReason: {
                                unified: finish_reason_to_unified(finish_reason),
                                raw: finish_reason ?? "stop",
                            },
                            usage: {
                                inputTokens: {
                                    total: usage?.prompt_tokens ?? 0,
                                    noCache: usage?.prompt_tokens ?? 0,
                                    cacheRead: usage?.prompt_tokens_details?.cached_tokens ?? 0,
                                    cacheWrite: 0,
                                },
                                outputTokens: {
                                    total: usage?.completion_tokens ?? 0,
                                    text: usage?.completion_tokens ?? 0,
                                    reasoning: 0,
                                },
                            },
                            providerMetadata: {
                                [config.provider]: { upstream: route.label, model: route.modelID },
                            },
                        });
                        mark_key_success(route.apiKey);
                        finished_a_route = true;
                        break;
                    }
                    if (finished_a_route)
                        break;
                }
                if (!finished_a_route) {
                    controller.error(new Error(`${config.error_prefix} catalog exhausted: ${failures.join(" | ")}`));
                    return;
                }
                controller.close();
            },
        });
        return { stream };
    }
};
