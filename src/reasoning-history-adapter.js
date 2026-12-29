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

// Summary retry adapter for CheapInference. Same as reasoning_history_adapter
// but without message folding or truncation.
export const cheapinference_summary_retry_adapter = reasoning_history_adapter;