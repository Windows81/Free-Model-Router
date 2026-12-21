// Shared request repair for gateways that require reasoning_content on every
// earlier assistant message, such as CheapInference and Reflection Beam.
export const reasoning_history_adapter = (body) => ({
  ...body,
  messages: Array.isArray(body.messages)
    ? body.messages.map((message) => (
        message?.role === "assistant"
          ? { ...message, reasoning_content: message.reasoning_content || " " }
          : message
      ))
    : body.messages
})
