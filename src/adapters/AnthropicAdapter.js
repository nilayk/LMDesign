/**
 * Adapter for the Anthropic Messages API.
 * Implements ILLMAdapter contract from the plan (Section 5.4).
 */

export class AnthropicAdapter {
  constructor(settings) {
    this.settings = settings;
  }

  buildRequest(messages, tools, systemPrompt) {
    const body = {
      model: this.settings.modelName,
      max_tokens: this.settings.maxTokens,
      system: systemPrompt,
      messages: this._convertMessages(messages),
    };

    if (tools && tools.length > 0) {
      body.tools = tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.input_schema,
      }));
    }

    return {
      url: `${this.settings.baseUrl}/messages`,
      options: {
        method: "POST",
        headers: {
          "x-api-key": this.settings.apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      },
    };
  }

  parseResponse(raw) {
    const assistantTextParts = [];
    const toolCalls = [];

    for (const block of raw.content || []) {
      if (block.type === "text") {
        assistantTextParts.push(block.text);
      } else if (block.type === "tool_use") {
        toolCalls.push({
          id: block.id,
          toolName: block.name,
          parameters: block.input || {},
        });
      }
    }

    return {
      assistantText: assistantTextParts.join(""),
      toolCalls,
      inputTokens: raw.usage?.input_tokens,
      outputTokens: raw.usage?.output_tokens,
      stopReason: raw.stop_reason === "tool_use" ? "tool_use" : "end_turn",
    };
  }

  buildToolResultMessage(toolResults) {
    return {
      role: "user",
      content: toolResults.map(({ call, result }) => ({
        type: "tool_result",
        tool_use_id: call.id,
        content: JSON.stringify(result),
      })),
    };
  }

  /**
   * Convert internal message format to Anthropic's expected shape.
   * Anthropic expects alternating user/assistant roles with content blocks.
   */
  _convertMessages(messages) {
    return messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => {
        if (typeof m.content === "string") {
          return { role: m.role, content: m.content };
        }
        return m;
      });
  }
}
