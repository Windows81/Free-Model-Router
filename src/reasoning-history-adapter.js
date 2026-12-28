// Shared request repair for gateways that require reasoning_content on every
// earlier assistant message, such as CheapInference and Reflection Beam.
// Only touches assistant messages that are missing reasoning_content, leaving
// all other messages (and their original object references) untouched.

export const reasoning_history_adapter = (body) => {
  if (!Array.isArray(body?.messages))
    return body;
  let changed = false;
  const messages = body.messages.map((message) => {
    if (message?.role === "assistant" && !message.reasoning_content) {
      changed = true;
      return { ...message, reasoning_content: " " };
    }
    return message;
  });
  return changed ? { ...body, messages } : body;
};

// Adds reasoning_content to an assistant message if missing. Used by the
// cheaperinference summary retry adapter to repair tail messages.
export const ci_reasoning = (message) => {
  if (message?.role === "assistant" && !message.reasoning_content) {
    return { ...message, reasoning_content: " " };
  }
  return message;
};

// Summary retry adapter for CheapInference. Folds older conversation messages
// into a summary user message and keeps the most recent 100 messages.
export const cheapinference_summary_retry_adapter = (body) => {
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
      { role: "user", content: `Prior conversation summary:\n${summary_lines.join("\n")}` },
      ...tail.map(ci_reasoning)
    ]
  };
};