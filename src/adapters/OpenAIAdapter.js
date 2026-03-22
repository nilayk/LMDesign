/**
 * Adapter for OpenAI Chat Completions API.
 * Also works with Ollama, LM Studio, and any OpenAI-compatible endpoint.
 * Implements ILLMAdapter contract from the plan (Section 5.4).
 */

export class OpenAIAdapter {
  constructor(settings) {
    this.settings = settings;
  }

  buildRequest(messages, tools, systemPrompt) {
    const headers = { "Content-Type": "application/json" };
    if (this.settings.apiKey) {
      headers["Authorization"] = `Bearer ${this.settings.apiKey}`;
    }

    const body = {
      model: this.settings.modelName,
      max_tokens: this.settings.maxTokens,
      temperature: this.settings.temperature,
      messages: [
        { role: "system", content: systemPrompt },
        ...this._convertMessages(messages),
      ],
    };

    if (tools && tools.length > 0) {
      body.tools = tools.map((t) => ({
        type: "function",
        function: {
          name: t.name,
          description: t.description,
          parameters: t.input_schema,
        },
      }));
    }

    return {
      url: `${this.settings.baseUrl}/chat/completions`,
      options: {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      },
    };
  }

  parseResponse(raw) {
    const choice = raw.choices?.[0];
    if (!choice) {
      return { assistantText: "", toolCalls: [], stopReason: "end_turn" };
    }

    const msg = choice.message;
    const toolCalls = (msg.tool_calls || []).map((tc) => ({
      id: tc.id,
      toolName: tc.function.name,
      parameters: JSON.parse(tc.function.arguments || "{}"),
    }));

    const stopReason = choice.finish_reason === "tool_calls" ? "tool_use" : "end_turn";

    return {
      assistantText: msg.content || "",
      toolCalls,
      inputTokens: raw.usage?.prompt_tokens,
      outputTokens: raw.usage?.completion_tokens,
      stopReason,
    };
  }

  buildToolResultMessage(toolResults) {
    return toolResults.map(({ call, result }) => ({
      role: "tool",
      tool_call_id: call.id,
      content: JSON.stringify(result),
    }));
  }

  _convertMessages(messages) {
    return messages
      .filter((m) => m.role === "user" || m.role === "assistant" || m.role === "tool")
      .map((m) => {
        if (typeof m.content === "string") {
          return { role: m.role, content: m.content };
        }
        return m;
      });
  }
}
