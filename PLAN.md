# LM Design Plugin
### UXP Extension · Serverless Architecture · Project Plan & Technical Specification
**Version 2.0 · March 2026**

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Goals & Scope](#2-goals--scope)
3. [Architecture Overview](#3-architecture-overview)
4. [Phased Roadmap & Milestones](#4-phased-roadmap--milestones)
5. [Technical Specification](#5-technical-specification)
6. [LLM Tool Definitions](#6-llm-tool-definitions)
7. [Agent Briefing Prompt](#7-agent-briefing-prompt)
8. [Risks & Mitigations](#8-risks--mitigations)
9. [Resolved Design Decisions](#9-resolved-design-decisions)
10. [Testing & QA](#10-testing--qa)
11. [Build, Package & Release](#11-build-package--release)
12. [Marketplace & Compliance](#12-marketplace--compliance)
13. [Observability & Support](#13-observability--support)
14. [Internationalization](#14-internationalization)

---

## 1. Executive Summary

This document is a complete project plan and agent briefing for building a **fully serverless** AI-powered UXP plugin for Adobe InDesign. There is no backend. The plugin runs entirely inside InDesign, communicates directly with LLM provider APIs (Anthropic Claude and OpenAI-compatible endpoints including Ollama and LM Studio), and manipulates the InDesign document via the UXP scripting API.

Users configure their provider, API key, and model in a Settings panel inside the plugin. All API calls are made from the plugin's UXP runtime using `fetch`. Secrets are stored in UXP `SecureStorage`.

**This document serves three purposes:**

- A human-readable project plan (phases, milestones, risks)
- A structured technical specification (architecture, APIs, data contracts)
- An agent briefing prompt — paste Section 7 directly into a coding agent (Claude, Cursor, GPT-4o, etc.) to begin implementation

> **Key architectural decision:** The plugin is the orchestrator. No proxy, no backend, no server. The UXP runtime calls LLM APIs directly over HTTPS, parses tool calls, and executes them against the InDesign DOM — all within the plugin process.

> **v1 scope:** Text editing, layout manipulation, and style/typography. Image generation is deferred to v2.

---

## 2. Goals & Scope

### 2.1 Primary Goals

- Embed a fully functional chat interface inside an InDesign UXP panel
- Call Claude and OpenAI-compatible APIs directly from the plugin — zero backend infrastructure
- Support both cloud providers (Anthropic, OpenAI) and local models (Ollama, LM Studio) via OpenAI-compatible API
- Allow the LLM to read document state and write changes back via tool calls
- Store credentials securely using UXP `SecureStorage` — never in code or localStorage
- Ship a production-ready plugin that passes Adobe marketplace review

### 2.2 Capability Pillars (v1)

| Pillar | Example User Prompts | Primary UXP/DOM APIs |
|---|---|---|
| **Text Editing & Rewriting** | "Rewrite this headline to be punchier", "Fix all spelling errors on page 3" | `story.contents`, `textFrame.texts`, `findChangegrep` |
| **Layout Manipulation** | "Move the sidebar to the left", "Make this frame 30% wider", "Duplicate this spread" | `pageItem.geometricBounds`, `page.duplicate`, layer APIs |
| **Style & Typography** | "Apply the 'Body Copy' style to all captions", "Increase leading by 2pt everywhere" | `paragraphStyle.apply`, `characterStyle.apply`, `textFramePreferences` |

### 2.3 Out of Scope (v1)

- Image generation and asset replacement (deferred to v2)
- Backend / proxy server of any kind
- Multi-user collaboration
- Real-time co-pilot / continuous suggestions
- InDesign Server / headless integration
- CEP (legacy extension framework) support

### 2.4 Supported LLM Providers

| Provider | API Style | Default Base URL | Notes |
|---|---|---|---|
| Anthropic Claude | Anthropic Messages API | `https://api.anthropic.com/v1` | Requires `x-api-key` header; native tool use format |
| OpenAI | OpenAI Chat Completions | `https://api.openai.com/v1` | Bearer token auth; `tools` array format |
| Ollama | OpenAI-compatible | `http://localhost:11434/v1` | No API key needed; user sets base URL |
| LM Studio | OpenAI-compatible | `http://localhost:1234/v1` | No API key needed; user sets base URL |
| Any OpenAI-compatible | OpenAI Chat Completions | User-defined | Custom base URL + optional API key |

---

## 3. Architecture Overview

### 3.1 Serverless Component Map

```
┌──────────────────────────────────────────────────────────────────┐
│                    InDesign UXP Plugin                           │
│                                                                  │
│  ┌─────────────────────┐      ┌─────────────────────────────┐   │
│  │     React UI        │      │     Plugin Runtime          │   │
│  │                     │      │                             │   │
│  │  ┌───────────────┐  │      │  ┌──────────────────────┐  │   │
│  │  │  ChatPanel    │◄─┼──────┼─►│  LLM Orchestrator    │  │   │
│  │  │  MessageList  │  │      │  │  · Builds context    │  │   │
│  │  │  InputBar     │  │      │  │  · Calls LLM API     │  │   │
│  │  └───────────────┘  │      │  │  · Parses tool calls │  │   │
│  │  ┌───────────────┐  │      │  │  · Dispatches tools  │  │   │
│  │  │ SettingsPanel │  │      │  └──────────┬───────────┘  │   │
│  │  │ · Provider    │  │      │             │               │   │
│  │  │ · API Key     │  │      │  ┌──────────▼───────────┐  │   │
│  │  │ · Model       │  │      │  │  Tool Dispatcher     │  │   │
│  │  │ · Base URL    │  │      │  │  · editTextFrame     │  │   │
│  │  └───────────────┘  │      │  │  · movePageItem      │  │   │
│  └─────────────────────┘      │  │  · applyStyle  ...   │  │   │
│                               │  └──────────┬───────────┘  │   │
│                               │             │ UXP scripting │   │
│                               │  ┌──────────▼───────────┐  │   │
│                               │  │   InDesign DOM       │  │   │
│                               │  │   (document, pages,  │  │   │
│                               │  │    frames, styles)   │  │   │
│                               │  └──────────────────────┘  │   │
│                               └─────────────────────────────┘   │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                  UXP SecureStorage                       │   │
│  │   apiKey · provider · modelName · baseUrl · prefs        │   │
│  └──────────────────────────────────────────────────────────┘   │
└──────────────────────────────┬───────────────────────────────────┘
                               │ fetch() over HTTPS / localhost
                ┌──────────────┴──────────────┐
                │                             │
      ┌─────────▼──────────┐      ┌──────────▼──────────┐
      │   Anthropic API    │      │  OpenAI-compatible   │
      │   claude-*         │      │  OpenAI / Ollama /   │
      │                    │      │  LM Studio / other   │
      └────────────────────┘      └─────────────────────┘
```

### 3.2 Data Flow (Single Request Cycle)

```
1. User types prompt in ChatPanel
        │
2. Plugin reads InDesign DOM → builds DocumentContext payload
        │
3. LLM Orchestrator selects provider adapter (Anthropic or OpenAI-compat)
        │
4. Adapter formats request (messages + tool definitions + system prompt)
   and calls fetch() directly to the provider's API endpoint
        │
5. Provider responds with assistant message + one or more tool_use blocks
        │
6. Orchestrator loops: for each tool call →
      a. Validate tool name + parameters
      b. Dispatch to tool handler
      c. Handler executes UXP DOM mutation inside app.doScript()
      d. Collect result { success, data, error }
        │
7. Tool results appended to message history as tool_result blocks
   → send back to LLM for final summary response
        │
8. Final assistant message rendered in ChatPanel
```

### 3.3 Provider Adapter Pattern

The orchestrator uses a thin adapter layer so all tool-call logic is provider-agnostic:

```
ILLMAdapter (interface)
├── AnthropicAdapter    → Anthropic Messages API format
│                         content blocks, tool_use / tool_result types
│                         x-api-key header auth
└── OpenAIAdapter       → OpenAI Chat Completions format
                          tools array, tool_calls / tool role messages
                          Bearer token auth (omitted if key is empty)
                          Works for: OpenAI, Ollama, LM Studio, any compatible endpoint
```

Both adapters implement the same interface:
- `buildRequest(messages, tools, systemPrompt)` → provider-specific fetch options + URL
- `parseResponse(raw)` → normalized `LLMResponse` with tool calls extracted
- `buildToolResultMessage(toolResults)` → provider-specific result message shape

### 3.4 Technology Stack

| Layer | Technology | Notes |
|---|---|---|
| Plugin UI | React 18 + UXP Spectrum Web Components | Adobe's sanctioned UI kit for UXP |
| Plugin Runtime | UXP JavaScript (ES2020) | Runs inside InDesign's UXP host |
| HTTP Client | UXP `fetch` (built-in) | Available natively in UXP — no axios needed |
| Secret Storage | UXP `secureStorage` | Encrypted, sandboxed per plugin |
| LLM (cloud) | Anthropic Claude / OpenAI | Direct API calls from the plugin |
| LLM (local) | Ollama / LM Studio | OpenAI-compatible; user sets localhost base URL |
| Build tooling | Webpack 5 + `@adobe/create-ccweb-add-on` | Standard UXP plugin scaffolding |

---

## 4. Phased Roadmap & Milestones

### Phase 0 — Foundation

**Goal:** Plugin scaffolded, Settings panel working, end-to-end LLM call proven with both providers.

- [ ] Bootstrap project manually (Webpack 5 + React 18 scaffold; `@adobe/create-ccweb-add-on` is for Express, not InDesign)
- [ ] Configure `manifest.json` with correct network permissions (Anthropic, OpenAI, localhost)
- [ ] Build Settings panel UI: provider dropdown, API key input, model name, base URL, Save button
- [ ] Implement `storage.js` — `SecureStorage` get/set/clear wrappers for all credentials
- [ ] Implement `AnthropicAdapter` — minimal, no tools, send "hello", confirm response renders
- [ ] Implement `OpenAIAdapter` — same test against a local Ollama instance
- [ ] Build minimal ChatPanel (message list + input bar)
- [ ] Wire everything: user types → correct adapter selected → response shown in panel

**Milestone 0 Exit Criteria:** Chat works end-to-end with both Anthropic and an Ollama local model. API key survives InDesign restart (SecureStorage). No credentials hardcoded anywhere.

---

### Phase 1 — Document Context & First Tools

**Goal:** Plugin reads the live InDesign document and executes its first real tool calls.

- [ ] Implement `contextBuilder.js` — serializes `DocumentContext` from InDesign DOM
- [ ] Inject context into both adapters' system prompt on every request
- [ ] Implement `get_text_frames` tool handler
- [ ] Implement `edit_text_frame` tool handler with `app.doScript` undo grouping
- [ ] Implement `find_replace_text` tool handler
- [ ] Multi-turn tool loop: continue sending tool results back to LLM until `stop_reason === "end_turn"` (cap at 10 iterations)
- [ ] Handle no-document state gracefully (clear UI message if nothing is open)
- [ ] Show per-message token usage where the provider returns it

**Milestone 1 Exit Criteria:** User selects a text frame, types "make this headline all caps", content updates in InDesign. Cmd+Z cleanly reverts the change.

---

### Phase 2 — Layout Manipulation

**Goal:** Full layout read/write tool coverage.

- [ ] Implement `get_page_items` — all items on current spread with IDs, types, bounds, layers
- [ ] Implement `move_page_item` — absolute position or relative delta
- [ ] Implement `resize_page_item` — width/height with optional aspect ratio lock
- [ ] Implement `duplicate_item` — same or different page, configurable offset
- [ ] Implement `set_layer_visibility`
- [ ] Natural-language coordinate resolution ("top-right corner" → compute from page bounds)
- [ ] Re-query context on each turn so selection changes mid-conversation are picked up

**Milestone 2 Exit Criteria:** User says "move the logo frame to the top-right corner of the page" and it repositions correctly. Works with both Anthropic and an OpenAI-compatible provider.

---

### Phase 3 — Style & Typography

**Goal:** Full style introspection and application.

- [ ] Implement `list_paragraph_styles`
- [ ] Implement `list_character_styles`
- [ ] Implement `apply_paragraph_style` — whole frame, paragraph index, or regex match
- [ ] Implement `apply_character_style` — character range within a frame
- [ ] Implement `modify_text_properties` — direct font, size, leading, tracking, color, alignment
- [ ] Implement `create_paragraph_style` — LLM can define and save a new style
- [ ] Surface change summary in tool result messages (what style was applied, to how many paragraphs)

**Milestone 3 Exit Criteria:** User says "apply the Subhead style to every paragraph that starts with a number" and the plugin correctly identifies and re-styles those paragraphs across the document.

---

### Phase 4 — Polish & Marketplace Prep

**Goal:** Production quality, security hardened, ready for Adobe review.

- [ ] Conversation history persistence across InDesign restarts (UXP file storage, keyed per document)
- [ ] Streaming support: stream token responses to chat UI via `ReadableStream` (progressive enhancement — fall back gracefully if not supported)
- [ ] Settings: "Test connection" button that pings the configured endpoint with a minimal request
- [ ] Local model warning: detect when a model returns plain text instead of tool calls, show actionable message with recommended model names
- [ ] Confirmation dialogs for large-scope operations (e.g. "This will modify 14 text frames. Continue?")
- [ ] Error handling: surface InDesign DOM errors as clear, actionable messages — never raw stack traces
- [ ] Accessibility audit: full keyboard navigation, ARIA labels, Spectrum component usage
- [ ] Security review checklist: no keys in bundle, no keys in logs, no keys in error messages
- [ ] Write marketplace listing: description, screenshots, privacy policy (no data leaves plugin except to user's chosen LLM provider)
- [ ] Record demo video + write user documentation

**Milestone 4 Exit Criteria:** Plugin submitted to Adobe marketplace for review.

---

## 5. Technical Specification

### 5.1 Plugin Manifest (`manifest.json`)

```json
{
  "manifestVersion": 5,
  "id": "com.amaltaas.lm-design",
  "name": "LM Design",
  "version": "1.0.0",
  "host": [
    { "app": "InDesign", "minVersion": "18.0" }
  ],
  "entrypoints": [
    {
      "type": "panel",
      "id": "ai-agent-panel",
      "label": "AI Agent",
      "main": "index.html",
      "minimumSize": { "width": 320, "height": 480 },
      "preferredDockedSize": { "width": 360, "height": 600 }
    }
  ],
  "requiredPermissions": {
    "network": {
      "domains": [
        "https://api.anthropic.com",
        "https://api.openai.com",
        "http://localhost",
        "https://localhost"
      ]
    },
    "clipboard": "readwrite"
  }
}
```

> **Note on localhost:** `http://localhost` must be declared explicitly to allow calls to Ollama and LM Studio running on the user's machine.

---

### 5.2 Settings Data Model

Stored entirely in UXP `secureStorage`. Nothing written to disk in plaintext.

```typescript
interface PluginSettings {
  provider: "anthropic" | "openai" | "openai-compatible";
  apiKey: string;       // Empty string for local models that don't require auth
  modelName: string;    // e.g. "claude-sonnet-4-6", "gpt-4o", "llama3"
  baseUrl: string;      // Full base URL including /v1
  temperature: number;  // Default 0.3 for editing tasks
  maxTokens: number;    // Default 4096
}

// Pre-filled when user selects a provider in Settings
const PROVIDER_PRESETS = {
  anthropic:           { baseUrl: "https://api.anthropic.com/v1",  defaultModel: "claude-sonnet-4-6" },
  openai:              { baseUrl: "https://api.openai.com/v1",     defaultModel: "gpt-4o" },
  "openai-compatible": { baseUrl: "http://localhost:11434/v1",     defaultModel: "llama3" },
};
```

---

### 5.3 Document Context Payload

Built fresh before every LLM request by querying the InDesign DOM.

```typescript
interface DocumentContext {
  documentName: string;
  pageCount: number;
  currentSpreadIndex: number;      // 0-indexed
  units: "px" | "pt" | "mm" | "in";
  selection: SelectedItem[];
  availableParagraphStyles: string[];
  availableCharacterStyles: string[];
  availableLayers: LayerInfo[];
}

interface SelectedItem {
  id: string;
  type: "TextFrame" | "Rectangle" | "Oval" | "Group" | "GraphicLine" | "Polygon";
  label: string;
  geometricBounds: [top: number, left: number, bottom: number, right: number];
  contentPreview?: string;       // First 300 chars if TextFrame
  paragraphStyleName?: string;
}

interface LayerInfo {
  name: string;
  visible: boolean;
  locked: boolean;
}
```

---

### 5.4 LLM Adapter Interface

```typescript
interface ILLMAdapter {
  buildRequest(
    messages: ConversationMessage[],
    tools: ToolDefinition[],
    systemPrompt: string
  ): { url: string; options: RequestInit };

  parseResponse(raw: unknown): LLMResponse;

  buildToolResultMessage(
    toolResults: { call: ToolCall; result: ToolResult }[]
  ): ConversationMessage;
}

interface LLMResponse {
  assistantText: string;
  toolCalls: ToolCall[];
  inputTokens?: number;
  outputTokens?: number;
  stopReason: "end_turn" | "tool_use" | "max_tokens" | "stop";
}

interface ToolCall {
  id: string;           // Provider-issued ID (required for result routing)
  toolName: string;
  parameters: Record<string, unknown>;
}

interface ToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
}
```

---

### 5.5 Anthropic Adapter — Key Details

```typescript
// Request
{
  url: `${settings.baseUrl}/messages`,
  options: {
    method: "POST",
    headers: {
      "x-api-key": settings.apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model: settings.modelName,
      max_tokens: settings.maxTokens,
      system: systemPrompt,
      tools: tools,       // Anthropic tool schema format
      messages: messages  // role: user/assistant with content blocks
    })
  }
}

// Tool result message (Anthropic format)
{
  role: "user",
  content: [
    {
      type: "tool_result",
      tool_use_id: call.id,
      content: JSON.stringify(result)
    }
  ]
}
```

---

### 5.6 OpenAI-Compatible Adapter — Key Details

Works for OpenAI, Ollama, LM Studio, and any OpenAI spec-compliant endpoint.

```typescript
// Request
{
  url: `${settings.baseUrl}/chat/completions`,
  options: {
    method: "POST",
    headers: {
      // Authorization header omitted entirely when apiKey is empty (Ollama/LM Studio)
      ...(settings.apiKey ? { "Authorization": `Bearer ${settings.apiKey}` } : {}),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: settings.modelName,
      max_tokens: settings.maxTokens,
      temperature: settings.temperature,
      tools: tools,   // OpenAI tool schema format
      messages: [
        { role: "system", content: systemPrompt },
        ...messages
      ]
    })
  }
}

// Tool result message (OpenAI format)
{
  role: "tool",
  tool_call_id: call.id,
  content: JSON.stringify(result)
}
```

> **Local model note:** Not all local models support tool calling reliably. When a plain-text response is returned despite tools being sent, the plugin surfaces: *"This model may not support tool use. Try llama3.1 or mistral-nemo."*

---

### 5.7 Tool Dispatcher

```javascript
// runtime/dispatcher.js
import { app, ScriptLanguage, UndoModes } from "indesign";

const handlers = {
  get_text_frames:         require("./tools/getTextFrames"),
  edit_text_frame:         require("./tools/editTextFrame"),
  find_replace_text:       require("./tools/findReplaceText"),
  get_page_items:          require("./tools/getPageItems"),
  move_page_item:          require("./tools/movePageItem"),
  resize_page_item:        require("./tools/resizePageItem"),
  duplicate_item:          require("./tools/duplicateItem"),
  set_layer_visibility:    require("./tools/setLayerVisibility"),
  list_paragraph_styles:   require("./tools/listParagraphStyles"),
  list_character_styles:   require("./tools/listCharacterStyles"),
  apply_paragraph_style:   require("./tools/applyParagraphStyle"),
  apply_character_style:   require("./tools/applyCharacterStyle"),
  modify_text_properties:  require("./tools/modifyTextProperties"),
  create_paragraph_style:  require("./tools/createParagraphStyle"),
};

export async function dispatch(toolCall) {
  const handler = handlers[toolCall.toolName];
  if (!handler) {
    return { success: false, error: `Unknown tool: ${toolCall.toolName}` };
  }
  const doc = app.activeDocument;
  if (!doc) {
    return { success: false, error: "No document is open in InDesign." };
  }
  try {
    const result = await app.doScript(
      () => handler(toolCall.parameters, doc),
      ScriptLanguage.JAVASCRIPT,
      undefined,
      UndoModes.ENTIRE_SCRIPT,
      `AI Agent: ${toolCall.toolName}`
    );
    return { success: true, data: result };
  } catch (err) {
    return { success: false, error: err.message };
  }
}
```

---

### 5.8 Implementation Edge Cases

These must be addressed during Phases 1–2 tool handler implementation to avoid rework.

#### 5.8.1 Stable Item IDs

All `frame_id` and `item_id` values exchanged with the LLM are the **string representation of the InDesign DOM `id` property** (e.g. `"247"`). This is a numeric identifier assigned by InDesign to every page item and persisted within a document session.

- Tool handlers resolve IDs via `doc.pageItems.itemByID(parseInt(id))`. If the item is not found (deleted, or stale after undo/redo), the handler returns `{ success: false, error: "Item not found — it may have been deleted or undone. Call get_page_items to refresh." }`.
- `get_text_frames` and `get_page_items` always return fresh IDs. The LLM is instructed to call these before any write operation — never cache or reuse IDs across turns.
- After a `duplicate_item` call, the result includes the **new item's ID** so the LLM can reference it in follow-up operations without another get call.

#### 5.8.2 Threaded Text Frames

InDesign text frames can be threaded into a single *story* that flows across multiple frames. The tool contract handles this as follows:

- `get_text_frames` returns **one entry per frame**, not per story. Each entry includes a `storyId` field so the LLM can see which frames share content.
- `edit_text_frame` with `mode: "replace_all"` replaces the **entire story content** (all threaded frames), not just the targeted frame's visible portion. The tool description must make this clear.
- `contentPreview` in the context payload shows only the portion of the story that is visible within each frame's bounds. Overset text (content that doesn't fit) is noted with an `oversetChars: number` field on the frame entry.

#### 5.8.3 Coordinate System

All geometric values (`geometricBounds`, `absolute_position`, `delta`, `width`, `height`) use the **document's active measurement units** as reported in `DocumentContext.units`. The coordinate origin is the **top-left corner of the page** that contains the item (not the spread or pasteboard origin).

- `geometricBounds` uses InDesign's standard order: `[top, left, bottom, right]`.
- For Phase 2's natural-language coordinate resolution ("top-right corner"), the orchestrator computes target positions from `page.bounds` in the current unit system before passing them to `move_page_item`. A margin inset of 0 is used by default; the LLM may apply a sensible margin if the user's request implies one.

#### 5.8.4 Parallel Tool Calls

Some LLM providers (notably OpenAI-compatible) may return **multiple tool calls in a single response**. The dispatcher executes them **sequentially in the order returned** — not in parallel — to prevent conflicting DOM mutations (e.g. two moves to the same item).

- Read-only tools (`get_text_frames`, `get_page_items`, `list_paragraph_styles`, `list_character_styles`) are safe to execute in any order, but the simplicity of sequential execution outweighs the minor latency cost.
- All results are collected and sent back in a single tool-results message to the LLM.

#### 5.8.5 Request Lifecycle & Cancellation

The orchestrator holds an `AbortController` instance for the active LLM request. This enables:

- **User cancellation:** If the user sends a new message or clicks a "Stop" button while a turn is in progress, `controller.abort()` is called. The `fetch` promise rejects with an `AbortError`, and the orchestrator appends a *"Request cancelled."* system message to the chat.
- **Panel close:** If the UXP panel is closed mid-request, the abort fires on cleanup to avoid orphaned network calls.
- **Send button state:** The Send button is disabled (and replaced with a Stop button) while a turn is active. This prevents duplicate requests.

#### 5.8.6 Module Bundling

The sample `require()` calls in Section 5.7 are illustrative. In the actual Webpack 5 build, tool handlers are imported via **static ES module imports** so the bundler can resolve and tree-shake them:

```javascript
import { getTextFrames } from "./tools/getTextFrames";
import { editTextFrame } from "./tools/editTextFrame";
// ... all handlers statically imported

const handlers = {
  get_text_frames: getTextFrames,
  edit_text_frame: editTextFrame,
  // ...
};
```

Dynamic `require` or `import()` by tool name is not used — all handlers must be statically analyzable at build time.

---

## 6. LLM Tool Definitions

Tool schemas written in JSON Schema. Both adapters translate these into their provider's native format before sending.

### 6.1 Text Tools

```json
[
  {
    "name": "get_text_frames",
    "description": "Returns all text frames on the current spread (or selection) with their IDs, content previews, bounding boxes, and applied paragraph style. Always call this before editing — never guess a frame ID.",
    "input_schema": {
      "type": "object",
      "properties": {
        "scope": {
          "type": "string",
          "enum": ["selection", "current_spread", "all_pages"],
          "default": "current_spread"
        }
      }
    }
  },
  {
    "name": "edit_text_frame",
    "description": "Replaces or rewrites the full content of a text frame. Use \\n for paragraph breaks. Call get_text_frames first to confirm the frame ID.",
    "input_schema": {
      "type": "object",
      "required": ["frame_id", "new_content"],
      "properties": {
        "frame_id": { "type": "string" },
        "new_content": { "type": "string" },
        "mode": {
          "type": "string",
          "enum": ["replace_all", "append", "prepend"],
          "default": "replace_all"
        }
      }
    }
  },
  {
    "name": "find_replace_text",
    "description": "Document-wide or scoped find/replace with optional regex support.",
    "input_schema": {
      "type": "object",
      "required": ["find", "replace"],
      "properties": {
        "find": { "type": "string" },
        "replace": { "type": "string" },
        "use_regex": { "type": "boolean", "default": false },
        "case_sensitive": { "type": "boolean", "default": false },
        "scope": {
          "type": "string",
          "enum": ["document", "current_spread", "selection"],
          "default": "document"
        }
      }
    }
  }
]
```

### 6.2 Layout Tools

```json
[
  {
    "name": "get_page_items",
    "description": "Returns all page items on the current spread — text frames, rectangles, ovals, groups — with IDs, types, labels, bounding boxes, and layer names. Call this before any move or resize operation.",
    "input_schema": {
      "type": "object",
      "properties": {
        "layer_filter": { "type": "string" },
        "type_filter": {
          "type": "string",
          "enum": ["TextFrame", "Rectangle", "Oval", "Group", "GraphicLine"]
        }
      }
    }
  },
  {
    "name": "move_page_item",
    "description": "Moves a page item to an absolute position or by a relative delta. Coordinates use the document's active unit system.",
    "input_schema": {
      "type": "object",
      "required": ["item_id"],
      "properties": {
        "item_id": { "type": "string" },
        "absolute_position": {
          "type": "object",
          "properties": {
            "x": { "type": "number", "description": "Left edge." },
            "y": { "type": "number", "description": "Top edge." }
          }
        },
        "delta": {
          "type": "object",
          "properties": {
            "dx": { "type": "number" },
            "dy": { "type": "number" }
          }
        }
      }
    }
  },
  {
    "name": "resize_page_item",
    "description": "Resizes a page item to the specified width and/or height.",
    "input_schema": {
      "type": "object",
      "required": ["item_id"],
      "properties": {
        "item_id": { "type": "string" },
        "width": { "type": "number" },
        "height": { "type": "number" },
        "maintain_aspect_ratio": { "type": "boolean", "default": true },
        "resize_from": {
          "type": "string",
          "enum": ["top_left", "center", "top_right", "bottom_left", "bottom_right"],
          "default": "top_left"
        }
      }
    }
  },
  {
    "name": "duplicate_item",
    "description": "Duplicates a page item, optionally on a different page and with a position offset.",
    "input_schema": {
      "type": "object",
      "required": ["item_id"],
      "properties": {
        "item_id": { "type": "string" },
        "target_page": { "type": "integer", "description": "1-indexed. Defaults to same page." },
        "offset": {
          "type": "object",
          "properties": { "dx": { "type": "number" }, "dy": { "type": "number" } },
          "default": { "dx": 10, "dy": 10 }
        }
      }
    }
  },
  {
    "name": "set_layer_visibility",
    "description": "Shows or hides a layer by name.",
    "input_schema": {
      "type": "object",
      "required": ["layer_name", "visible"],
      "properties": {
        "layer_name": { "type": "string" },
        "visible": { "type": "boolean" }
      }
    }
  }
]
```

### 6.3 Style & Typography Tools

```json
[
  {
    "name": "list_paragraph_styles",
    "description": "Returns all paragraph styles in the document with key typographic properties. Call before applying styles to know what is available.",
    "input_schema": { "type": "object", "properties": {} }
  },
  {
    "name": "list_character_styles",
    "description": "Returns all character styles in the document.",
    "input_schema": { "type": "object", "properties": {} }
  },
  {
    "name": "apply_paragraph_style",
    "description": "Applies a named paragraph style to a text frame. Targets all paragraphs, a specific index, or paragraphs matching a regex pattern.",
    "input_schema": {
      "type": "object",
      "required": ["style_name", "frame_id"],
      "properties": {
        "style_name": { "type": "string" },
        "frame_id": { "type": "string" },
        "paragraph_index": { "type": "integer", "description": "0-indexed. Omit for all." },
        "match_text_pattern": { "type": "string", "description": "Regex filter on paragraph content." }
      }
    }
  },
  {
    "name": "apply_character_style",
    "description": "Applies a named character style to a specific character range within a text frame.",
    "input_schema": {
      "type": "object",
      "required": ["style_name", "frame_id", "start_char", "end_char"],
      "properties": {
        "style_name": { "type": "string" },
        "frame_id": { "type": "string" },
        "start_char": { "type": "integer", "description": "0-indexed start offset." },
        "end_char": { "type": "integer", "description": "0-indexed end offset (exclusive)." }
      }
    }
  },
  {
    "name": "modify_text_properties",
    "description": "Directly sets typographic properties on a text frame without creating or applying a named style.",
    "input_schema": {
      "type": "object",
      "required": ["frame_id"],
      "properties": {
        "frame_id": { "type": "string" },
        "font_name": { "type": "string", "description": "Full PostScript name e.g. 'Helvetica-Bold'." },
        "font_size_pt": { "type": "number" },
        "leading_pt": { "type": "number", "description": "Use -1 for auto leading." },
        "tracking": { "type": "number", "description": "In 1/1000 em units." },
        "color_swatch_name": { "type": "string" },
        "alignment": {
          "type": "string",
          "enum": ["left", "center", "right", "justify", "justify_all"]
        }
      }
    }
  },
  {
    "name": "create_paragraph_style",
    "description": "Creates and saves a new paragraph style in the document.",
    "input_schema": {
      "type": "object",
      "required": ["style_name"],
      "properties": {
        "style_name": { "type": "string" },
        "based_on": { "type": "string", "description": "Existing style to inherit from." },
        "font_name": { "type": "string" },
        "font_size_pt": { "type": "number" },
        "leading_pt": { "type": "number" },
        "tracking": { "type": "number" },
        "alignment": { "type": "string", "enum": ["left", "center", "right", "justify"] },
        "space_before_pt": { "type": "number" },
        "space_after_pt": { "type": "number" }
      }
    }
  }
]
```

---

## 7. Agent Briefing Prompt

> **How to use:** Copy the block below verbatim and paste it as the system prompt when starting a coding agent session. Fill in `[YOUR_PLUGIN_ID]` and `[YOUR_COMPANY]` before use.

---

```
You are an expert Adobe UXP plugin developer. Build the InDesign AI Agent Plugin 
described below — a fully serverless UXP plugin that calls LLM APIs directly from 
within InDesign with zero backend infrastructure.

## Core Architecture Principle
There is NO backend server. The UXP plugin calls Anthropic and OpenAI-compatible 
APIs directly using the UXP built-in fetch(). All secrets are stored in UXP 
secureStorage. The plugin is the orchestrator, the API client, and the InDesign 
DOM executor — all in one process.

## Stack
- Adobe UXP (InDesign 18+)
- React 18 + UXP Spectrum Web Components
- UXP built-in fetch (no axios or node-fetch)
- UXP secureStorage for all credentials
- Webpack 5 + @adobe/create-ccweb-add-on scaffolding
- No backend. No server. No proxy.

## File Structure

indesign-ai-plugin/
├── manifest.json
├── webpack.config.js
├── package.json
└── src/
    ├── index.html
    ├── index.jsx                     # React entry, mounts <App />
    ├── App.jsx                       # Tab router: Chat | Settings
    ├── components/
    │   ├── ChatPanel.jsx             # Message list + input bar
    │   ├── MessageBubble.jsx         # Individual message renderer
    │   ├── InputBar.jsx              # Textarea + send button
    │   ├── SettingsPanel.jsx         # Provider/key/model config UI
    │   └── StatusBar.jsx             # Token count, connection status
    ├── runtime/
    │   ├── orchestrator.js           # Main loop: context → LLM → tools → response
    │   ├── contextBuilder.js         # Reads InDesign DOM → DocumentContext object
    │   ├── dispatcher.js             # Maps tool names → handler functions
    │   ├── storage.js                # SecureStorage get/set/clear wrappers
    │   └── tools/
    │       ├── getTextFrames.js
    │       ├── editTextFrame.js
    │       ├── findReplaceText.js
    │       ├── getPageItems.js
    │       ├── movePageItem.js
    │       ├── resizePageItem.js
    │       ├── duplicateItem.js
    │       ├── setLayerVisibility.js
    │       ├── listParagraphStyles.js
    │       ├── listCharacterStyles.js
    │       ├── applyParagraphStyle.js
    │       ├── applyCharacterStyle.js
    │       ├── modifyTextProperties.js
    │       └── createParagraphStyle.js
    └── adapters/
        ├── AnthropicAdapter.js       # Anthropic Messages API format
        └── OpenAIAdapter.js          # OpenAI Chat Completions (Ollama-compatible)

## Implementation Rules — Non-Negotiable

1. NEVER hardcode API keys. NEVER log API keys. Store ONLY in UXP secureStorage.

2. ALWAYS wrap InDesign DOM writes in app.doScript() with UndoModes.ENTIRE_SCRIPT
   and a label like "AI Agent: edit_text_frame" so users can undo AI actions.

3. ALWAYS call a get_* tool before any write tool. The LLM must never guess IDs.

4. Check app.activeDocument before every dispatch — return a clear error if null.

5. Multi-turn tool loops: after executing tool calls, send results back to the LLM
   and continue until stop_reason is "end_turn". Cap at 10 iterations max.

6. Local model compatibility: if the model returns plain text when tools were sent,
   surface this warning in the UI:
   "This model may not support tool use. Try llama3.1 or mistral-nemo."

7. The OpenAIAdapter must OMIT the Authorization header entirely when apiKey is
   empty — Ollama and LM Studio do not require or want this header.

8. React functional components and hooks only. No class components.

9. All tool handlers must return: { success: boolean, data?: any, error?: string }

10. manifest.json network permissions must include:
    "https://api.anthropic.com", "https://api.openai.com",
    "http://localhost", "https://localhost"

## System Prompt to Inject (in orchestrator.js)

You are an expert Adobe InDesign assistant embedded directly inside InDesign as a 
plugin panel. You have tools that let you read and modify the active InDesign document.

Rules:
- Always call get_text_frames or get_page_items FIRST before any edit. Never guess IDs.
- If the user's request is ambiguous, ask ONE clarifying question before acting.
- Make minimal, precise edits. Do not touch content the user didn't ask you to change.
- After completing edits, summarize what changed in 1-2 sentences.
- If a task cannot be done with your available tools, say so clearly.

Current document state:
{DOCUMENT_CONTEXT_JSON}

## Provider Settings Presets (pre-fill on provider selection)

- anthropic      → baseUrl: "https://api.anthropic.com/v1",  model: "claude-sonnet-4-6"
- openai         → baseUrl: "https://api.openai.com/v1",     model: "gpt-4o"
- openai-compat  → baseUrl: "http://localhost:11434/v1",      model: "llama3"

## Build Priority Order

Build in this exact sequence. Verify each works before proceeding.

1. Scaffold — manifest.json, webpack config, React shell renders inside InDesign
2. SettingsPanel + SecureStorage — save provider/key/model, verify persistence on restart
3. AnthropicAdapter — plain "hello" message, no tools, response in chat UI
4. OpenAIAdapter — same test with Ollama at localhost
5. contextBuilder.js — reads active document, log DocumentContext to console
6. orchestrator.js — injects context into system prompt, sends to active adapter
7. dispatcher.js + first two tools: get_text_frames and edit_text_frame
8. End-to-end test: "list my text frames" → tool call executes → result in UI
9. Remaining tools, one pillar at a time (layout, then style)
10. Polish: streaming, error handling, token display, undo verification

Plugin ID: [YOUR_PLUGIN_ID]
Company: Amaltaas Studio LLC

Start by creating manifest.json and the project scaffold. Ask for clarification on 
any data contract, tool behavior, or adapter format before implementing it.
```

---

## 8. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Local models don't support tool calling | High | Medium | Detect plain-text responses when tools were sent; surface specific warning with recommended model names (llama3.1, mistral-nemo) |
| `http://localhost` blocked in Adobe marketplace review | Medium | High | Test against review guidelines early; document the local model use case in the submission justification |
| UXP `fetch` doesn't support streaming in all InDesign versions | Medium | Low | Implement streaming as progressive enhancement; graceful non-streaming fallback |
| User accidentally overwrites content with a bad AI edit | Medium | High | All mutations in `app.doScript` undo groups; confirmation dialog for operations affecting more than 5 items |
| API key leaks via error message or console log | Low | Very High | Scrub all error output before display; never log request headers; SecureStorage exclusively |
| OpenAI API format drift causing adapter breakage | Low | Medium | Pin to a tested API version; isolate format logic inside adapters so updates are contained |
| InDesign DOM API differences across versions | Medium | Medium | Target InDesign 18 as minimum; test on 18 and latest; document version-specific workarounds |
| DocumentContext payload too large for model context window | Medium | Medium | Truncate `contentPreview` to 300 chars; limit scope to current spread for large documents; expose scope control in UI |

---

## 9. Resolved Design Decisions

These were originally open questions. Each is now decided and should not be re-debated during implementation.

### 9.1 Streaming

**Decision:** Defer to Phase 4. Build non-streaming request/response for all of Phases 0–3. In Phase 4, add streaming behind a feature flag gated on a `ReadableStream` capability check so it degrades gracefully on older InDesign builds. Non-streaming remains the permanent fallback.

### 9.2 Conversation Scope

**Decision:** Per-document history. Conversation state is keyed by a stable document identifier:

- **Saved documents:** use `document.fullName` (the file path).
- **Unsaved documents:** use `document.name` combined with a session-scoped UUID generated on first message, stored in memory only.

When the user switches the active document, the chat panel reloads the stored history for that document (or shows an empty state). A brief banner — *"Switched to: [document name]"* — confirms the transition. History is persisted to UXP file storage starting in Phase 4; before that, it lives in memory only and resets on plugin reload.

### 9.3 Confirmation Dialogs

**Decision:** Two rules, applied inside the dispatcher before executing a tool handler:

1. **Document-wide find/replace:** Always confirm when `find_replace_text` is called with `scope: "document"`. The confirmation message includes the match count (run a count-only query first).
2. **Bulk mutations:** Confirm when a single tool call would affect more than **5 items** (e.g. applying a style to 6+ paragraphs). The threshold is hardcoded at 5 for v1; expose it as a Settings value if user feedback warrants it.

Confirmation is surfaced as a Spectrum dialog in the chat panel. The LLM receives a `{ success: false, error: "User cancelled the operation." }` tool result if the user declines.

### 9.4 Context Size Budget

**Decision:** Enforce the following caps in `contextBuilder.js`:

| Parameter | Limit | Behavior when exceeded |
|---|---|---|
| `contentPreview` per text frame | 300 characters | Truncate with `"…"` suffix |
| Items returned by `get_text_frames` / `get_page_items` | 80 items max | Return first 80, append a `truncated: true` flag and `totalCount` in the response |
| Total serialized `DocumentContext` payload | 32,000 characters | Progressive reduction: drop `contentPreview` from non-selected items first, then limit to current spread only, then reduce item cap to 40 |

These limits are constants in `contextBuilder.js` so they can be tuned without touching adapter or orchestrator code.

### 9.5 Distribution Strategy

**Decision:** Adobe Marketplace is the primary distribution channel. The build and review process targets marketplace requirements (manifest permissions, privacy policy, listing assets). Direct `.ccx` download is a secondary channel using the exact same build artifact — no separate build configuration. Marketplace review constraints (especially network domain approval for `http://localhost`) drive architectural decisions.

### 9.6 Model Capability Detection (Test Connection)

**Decision:** The "Test connection" button in Settings performs an active probe:

1. Send a minimal request to the configured endpoint with a single no-op tool definition (e.g. `{ name: "ping", description: "No-op health check", input_schema: { type: "object", properties: {} } }`) and a trivial user message.
2. Check whether the response contains a well-formed `tool_calls` / `tool_use` block or a plain-text reply.
3. Display one of three results: **Connected (tool calling supported)**, **Connected (tool calling not detected — try llama3.1 or mistral-nemo)**, or **Connection failed** with the HTTP status or network error.

The reactive mid-conversation warning is retained as a secondary safety net for edge cases where tool support is intermittent.

---

## 10. Testing & QA

No automated test framework runs inside the UXP runtime, so testing is manual and matrix-driven. Automate what can run outside InDesign (adapter unit tests via Node + Jest).

### 10.1 Unit Tests (Node / Jest)

These run outside InDesign against mocked DOM objects:

- **Adapter formatting:** Verify `AnthropicAdapter.buildRequest` and `OpenAIAdapter.buildRequest` produce correct payloads for plain messages, tool calls, and tool results. Verify `parseResponse` normalizes both providers into the same `LLMResponse` shape.
- **Context builder serialization:** Given a mock document object, verify `contextBuilder` respects truncation limits (300-char preview, 80-item cap, 32k total) and produces valid `DocumentContext` JSON.
- **Dispatcher routing:** Verify unknown tool names return the expected error. Verify the handler map is complete (every tool in Section 6 has a corresponding entry).

### 10.2 Manual Test Matrix

Run through the following matrix at each milestone gate:

| Dimension | Values to cover |
|---|---|
| **OS** | Windows 11, macOS 14+ |
| **InDesign version** | 18.x (minimum), latest (20.x) |
| **Provider** | Anthropic Claude, OpenAI, Ollama (local), LM Studio (local) |
| **Document state** | No document open, empty document, single-page, 50+ page complex document, document with threaded text frames, document with locked layers |
| **Operation** | Each tool at least once, multi-turn conversation, undo after AI edit, cancel mid-request |

### 10.3 Key Scenarios

- **Undo integrity:** After every write-tool test, verify Cmd/Ctrl+Z reverts exactly the AI change and nothing else.
- **Stale ID handling:** Perform an AI edit, undo it, then ask the LLM to edit the same frame again — confirm the orchestrator re-queries IDs.
- **No-tool-calling model:** Connect to a model known not to support tools (e.g. a small GGUF via Ollama). Verify the warning message appears and no crash occurs.
- **Large context:** Open a 100-page document and send a prompt. Verify the context builder enforces its caps and the request succeeds without hitting a token limit error.
- **Network failure:** Disconnect the network mid-request. Verify the abort fires, the UI shows a clear error, and the Send button re-enables.
- **Empty states:** Open the plugin with no API key configured, with an unreachable base URL, and with an empty document. Verify each shows a clear, actionable message.

---

## 11. Build, Package & Release

### 11.1 Development Workflow

```
npm install                  # Install dependencies
npm run dev                  # Webpack dev build + watch mode
npm run load                 # Load plugin into InDesign via UXP Developer Tool (UDT)
```

The UXP Developer Tool sideloads the plugin from the `dist/` folder during development. Hot-reload is not available for UXP panels — after each rebuild, close and reopen the panel in InDesign, or use UDT's "Reload" button.

### 11.2 Production Build

```
npm run build                # Webpack production build (minified, no source maps)
npm run package              # Package dist/ into .ccx for distribution
```

The `package` script invokes the UXP packaging CLI (`@adobe/ccweb-add-on-scripts` or `uxp-cli`) to produce a `.ccx` file from the `dist/` directory and `manifest.json`.

### 11.3 Versioning

Follow semantic versioning. Bump `version` in both `package.json` and `manifest.json` together. Maintain a `CHANGELOG.md` with user-facing changes per release.

### 11.4 CI Considerations

A GitHub Actions workflow can run the Node/Jest adapter and context-builder tests on every push. InDesign-dependent tests cannot run in CI and remain manual.

---

## 12. Marketplace & Compliance

### 12.1 Listing Assets

- **Plugin icon:** 24x24 and 48x48 PNG, matching the LM Design brand.
- **Screenshots:** At least 3 — chat panel in use, settings panel, before/after of an AI edit.
- **Description:** Concise marketplace listing covering capabilities, supported providers, and the no-backend privacy model.
- **Demo video:** 60–90 second screencast showing a real editing workflow end-to-end.

### 12.2 Privacy Policy

The plugin's privacy stance is straightforward and must be documented in the listing:

- **No vendor backend.** The plugin contains no server component and transmits no data to the plugin developer (Amaltaas Studio LLC).
- **User-controlled API routing.** All LLM API calls go directly to the endpoint the user configures — Anthropic, OpenAI, or a localhost model server. The plugin developer never sees API keys or conversation content.
- **Local storage only.** API keys are stored in UXP `SecureStorage` (encrypted, sandboxed per plugin). Conversation history is stored in UXP local file storage, keyed per document. Nothing is written to cloud storage by the plugin.
- **No analytics or telemetry.** The plugin collects no usage data, crash reports, or analytics of any kind.

### 12.3 Network Domain Justification

The `http://localhost` permission will likely prompt questions during Adobe review. Prepare a justification document explaining:

- Local LLM servers (Ollama, LM Studio) are a core feature, not a workaround.
- The plugin never makes requests to arbitrary user-defined remote hosts — the base URL is always explicitly configured by the user in Settings.
- No data is sent to localhost unless the user has intentionally set up a local model server and pointed the plugin at it.

### 12.4 Third-Party API Terms

Remind users (in documentation, not in the plugin UI) that they are responsible for compliance with their chosen LLM provider's terms of service and usage policies. The plugin facilitates the API calls but does not intermediate or modify the provider relationship.

---

## 13. Observability & Support

### 13.1 Error Taxonomy

Surface errors in the chat panel as human-readable messages. Never show raw stack traces or HTTP response bodies. Categories:

| Category | Example | User-facing message pattern |
|---|---|---|
| **Network** | DNS failure, timeout, `AbortError` | "Could not reach [provider]. Check your internet connection and base URL in Settings." |
| **Authentication** | 401, 403 from provider | "Authentication failed. Verify your API key in Settings." |
| **Rate limit** | 429 from provider | "Rate limited by [provider]. Wait a moment and try again." |
| **Model error** | 400 / 422 from provider (bad model name, etc.) | "The provider returned an error: [sanitized message]. Check your model name in Settings." |
| **DOM error** | InDesign scripting exception | "InDesign encountered an error: [message]. The operation was rolled back (Ctrl+Z)." |
| **No document** | `app.activeDocument` is null | "No document is open. Open or create a document to start." |

### 13.2 Secret Scrubbing

Before any error message is displayed in the UI or written to the console:

1. Strip the `x-api-key` and `Authorization` header values from any HTTP error detail.
2. Replace any substring matching the stored API key with `[REDACTED]`.
3. Never log the full request `headers` object.

### 13.3 Debug Info Export

Provide a "Copy debug info" button (accessible from Settings or a long-press on the status bar) that copies to the clipboard:

- Plugin version, InDesign version, OS
- Configured provider and base URL (not the API key)
- Last error message and category
- Context builder stats (page count, item count, serialized size)

This gives users a structured block to paste into support requests without exposing secrets.

---

## 14. Internationalization

v1 is English-only. To minimize future rework:

- All user-facing strings (UI labels, error messages, confirmation dialog text) are defined as constants in a single `src/strings.js` module rather than inlined in components.
- The system prompt injected into the LLM is also sourced from `strings.js` so it can be localized if the plugin is translated.
- No locale-sensitive formatting is used in v1 (numbers use the document's unit system, not locale-formatted decimals).

Full localization (string extraction, locale bundles, language selector) is deferred to a future release based on demand.

---

*End of document. Reference links: [Adobe UXP Developer Docs](https://developer.adobe.com/indesign/uxp/) · [UXP SecureStorage API](https://developer.adobe.com/indesign/uxp/uxp-api/uxp-storage/) · [Anthropic Tool Use](https://docs.anthropic.com/en/docs/build-with-claude/tool-use) · [OpenAI Function Calling](https://platform.openai.com/docs/guides/function-calling)*
