import { AnthropicAdapter } from "../adapters/AnthropicAdapter";
import { OpenAIAdapter } from "../adapters/OpenAIAdapter";
import { buildDocumentContext } from "./contextBuilder";
import { dispatch } from "./dispatcher";
import { SYSTEM_PROMPT_TEMPLATE, ERRORS } from "../strings";

const MAX_TOOL_ITERATIONS = 10;

let activeController = null;

function getAdapter(settings) {
  if (settings.provider === "anthropic") {
    return new AnthropicAdapter(settings);
  }
  return new OpenAIAdapter(settings);
}

function buildSystemPrompt() {
  const context = buildDocumentContext();
  const contextJson = context ? JSON.stringify(context, null, 2) : '{ "error": "No document open" }';
  return SYSTEM_PROMPT_TEMPLATE.replace("{DOCUMENT_CONTEXT_JSON}", contextJson);
}

function getToolDefinitions() {
  return [];
}

function classifyHttpError(status) {
  if (status === 401 || status === 403) return ERRORS.AUTH;
  if (status === 429) return ERRORS.RATE_LIMIT;
  if (status >= 400 && status < 500) return ERRORS.MODEL;
  return ERRORS.UNKNOWN;
}

export async function sendMessage(conversationMessages, settings, onStatusChange) {
  activeController = new AbortController();
  const { signal } = activeController;

  const adapter = getAdapter(settings);
  const systemPrompt = buildSystemPrompt();
  const tools = getToolDefinitions();

  let messages = [...conversationMessages];
  let lastResponse = null;
  let iterations = 0;

  while (iterations < MAX_TOOL_ITERATIONS) {
    iterations++;

    const { url, options } = adapter.buildRequest(messages, tools, systemPrompt);
    options.signal = signal;

    const httpResponse = await fetch(url, options);
    if (!httpResponse.ok) {
      const errText = await httpResponse.text().catch(() => "");
      throw new Error(classifyHttpError(httpResponse.status) + (errText ? ` (${httpResponse.status})` : ""));
    }

    const raw = await httpResponse.json();
    lastResponse = adapter.parseResponse(raw);

    if (lastResponse.toolCalls.length === 0 || lastResponse.stopReason !== "tool_use") {
      break;
    }

    const toolResults = [];
    for (const call of lastResponse.toolCalls) {
      onStatusChange?.(`Running: ${call.toolName}`);
      const result = await dispatch(call);
      toolResults.push({ call, result });
    }

    messages.push({ role: "assistant", content: lastResponse.assistantText, toolCalls: lastResponse.toolCalls });

    const toolResultMsg = adapter.buildToolResultMessage(toolResults);
    if (Array.isArray(toolResultMsg)) {
      messages.push(...toolResultMsg);
    } else {
      messages.push(toolResultMsg);
    }
  }

  activeController = null;

  return {
    assistantText: lastResponse?.assistantText || "",
    inputTokens: lastResponse?.inputTokens,
    outputTokens: lastResponse?.outputTokens,
  };
}

export function cancelRequest() {
  if (activeController) {
    activeController.abort();
    activeController = null;
  }
}

/** Probes the configured endpoint with a no-op tool to verify connectivity and tool-calling support. */
export async function testConnection(settings) {
  const adapter = getAdapter(settings);
  const pingTool = [{
    name: "ping",
    description: "No-op health check tool.",
    input_schema: { type: "object", properties: {} },
  }];

  const messages = [{ role: "user", content: "Please call the ping tool to confirm you can use tools." }];
  const { url, options } = adapter.buildRequest(messages, pingTool, "You are a test assistant. Call the ping tool.");

  try {
    const response = await fetch(url, options);
    if (!response.ok) {
      return { connected: false, toolSupport: false, error: `HTTP ${response.status}` };
    }
    const raw = await response.json();
    const parsed = adapter.parseResponse(raw);
    const hasToolCalls = parsed.toolCalls.length > 0;
    return { connected: true, toolSupport: hasToolCalls };
  } catch (err) {
    return { connected: false, toolSupport: false, error: err.message };
  }
}
