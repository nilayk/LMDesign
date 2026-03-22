/**
 * All user-facing strings in one module for future localization.
 */

export const UI = {
  APP_NAME: "LM Design",
  TAB_CHAT: "Chat",
  TAB_SETTINGS: "Settings",

  // Chat panel
  CHAT_PLACEHOLDER: "Ask the AI to edit your document\u2026",
  CHAT_SEND: "Send",
  CHAT_STOP: "Stop",
  CHAT_WELCOME: "Open a document and ask me to edit text, move objects, or apply styles.",
  CHAT_NO_DOCUMENT: "No document is open. Open or create a document to start.",

  // Settings panel
  SETTINGS_PROVIDER: "Provider",
  SETTINGS_API_KEY: "API Key",
  SETTINGS_MODEL: "Model",
  SETTINGS_BASE_URL: "Base URL",
  SETTINGS_TEMPERATURE: "Temperature",
  SETTINGS_MAX_TOKENS: "Max Tokens",
  SETTINGS_SAVE: "Save",
  SETTINGS_SAVED: "Settings saved.",
  SETTINGS_TEST: "Test Connection",
  SETTINGS_TESTING: "Testing\u2026",
  SETTINGS_TEST_OK: "Connected (tool calling supported).",
  SETTINGS_TEST_NO_TOOLS: "Connected, but tool calling was not detected. Try a model like llama3.1 or mistral-nemo.",
  SETTINGS_TEST_FAIL: "Connection failed.",

  // Status bar
  STATUS_IDLE: "Ready",
  STATUS_THINKING: "Thinking\u2026",
  STATUS_TOOL: "Running tool\u2026",
};

export const ERRORS = {
  NETWORK: "Could not reach the provider. Check your internet connection and the base URL in Settings.",
  AUTH: "Authentication failed. Verify your API key in Settings.",
  RATE_LIMIT: "Rate limited by the provider. Wait a moment and try again.",
  MODEL: "The provider returned an error. Check your model name in Settings.",
  DOM: "InDesign encountered an error. The operation was rolled back (Ctrl+Z).",
  NO_DOCUMENT: "No document is open. Open or create a document to start.",
  NO_TOOL_SUPPORT: "This model may not support tool use. Try llama3.1 or mistral-nemo.",
  CANCELLED: "Request cancelled.",
  UNKNOWN: "An unexpected error occurred.",
};

export const SYSTEM_PROMPT_TEMPLATE = `You are an expert Adobe InDesign assistant embedded directly inside InDesign as a plugin panel. You have tools that let you read and modify the active InDesign document.

Rules:
- Always call get_text_frames or get_page_items FIRST before any edit. Never guess IDs.
- If the user's request is ambiguous, ask ONE clarifying question before acting.
- Make minimal, precise edits. Do not touch content the user didn't ask you to change.
- After completing edits, summarize what changed in 1-2 sentences.
- If a task cannot be done with your available tools, say so clearly.

Current document state:
{DOCUMENT_CONTEXT_JSON}`;
