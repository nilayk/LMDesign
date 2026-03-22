# CLAUDE.md

Guidelines for AI agents working on this codebase.

## Project overview

LM Design is a serverless Adobe InDesign UXP plugin that embeds an LLM chat interface. It calls Anthropic and OpenAI-compatible APIs directly from the UXP runtime — no backend, no proxy. The LLM reads document state via tool calls and mutates the InDesign DOM through a tool dispatcher.

The full spec lives in `PLAN.md`. Read it before making non-trivial changes.

## Build commands

```
npm install          # install dependencies
npm run dev          # webpack dev build + watch
npm run build        # webpack production build (output in dist/)
npm run package      # production build + package into .ccx installer
npm run package:only # package existing dist/ into .ccx (skip rebuild)
npm test             # jest unit tests
```

The `dist/` folder is loaded into InDesign via the UXP Developer Tool. After changes, reload the plugin in UDT. Manifest changes require a full unload/load cycle.

## Architecture rules

- **No backend.** The plugin calls LLM APIs directly via UXP `fetch()`. Never introduce a proxy, relay server, or backend service.
- **No hardcoded secrets.** API keys live exclusively in UXP `SecureStorage` (wrapped by `src/runtime/storage.js`). Never log, bundle, or surface keys in error messages.
- **Undo safety.** Every DOM-mutating tool handler must run inside `app.doScript()` with `UndoModes.ENTIRE_SCRIPT` and a descriptive label (`"AI Agent: <tool_name>"`). This is enforced in `src/runtime/dispatcher.js`.
- **Read before write.** The LLM must call a `get_*` tool before any write tool. Never guess frame or item IDs.
- **Provider-agnostic orchestration.** The orchestrator (`src/runtime/orchestrator.js`) uses an adapter interface; provider-specific logic stays inside `src/adapters/`. Both adapters implement `buildRequest`, `parseResponse`, and `buildToolResultMessage`.

## Key conventions

- **React functional components and hooks only.** No class components.
- **All user-facing strings** are defined in `src/strings.js`. Never inline display text in components.
- **Tool handlers** are statically imported in `src/runtime/dispatcher.js`. No dynamic `require()` or `import()` by tool name.
- **Tool handler return shape:** `{ success: boolean, data?: any, error?: string }`. Always.
- **Item IDs** are the string form of InDesign's `pageItem.id` property. Resolve via `doc.pageItems.itemByID(parseInt(id))`.
- **Coordinate system:** geometric bounds use `[top, left, bottom, right]` in the document's active measurement units, origin at the page top-left.
- **Context budget:** `contentPreview` max 300 chars, max 80 items per query, max 32k chars total serialized context. Constants live in `src/runtime/contextBuilder.js`.

## File layout

```
src/
  index.jsx               React entry point
  App.jsx                 Tab router (Chat | Settings)
  app.css                 Global styles (dark theme, CSS variables)
  strings.js              All UI text and error messages
  components/             React UI components
  runtime/
    orchestrator.js       Main loop: context -> LLM -> tools -> response
    contextBuilder.js     Reads InDesign DOM -> DocumentContext JSON
    dispatcher.js         Maps tool names -> handlers, runs in doScript
    storage.js            SecureStorage wrappers
    tools/                Individual tool handler files (Phase 1+)
  adapters/
    AnthropicAdapter.js   Anthropic Messages API format
    OpenAIAdapter.js      OpenAI Chat Completions (also Ollama, LM Studio)
```

## Adding a new tool

1. Create `src/runtime/tools/<toolName>.js` exporting a function `(params, doc) => result`.
2. Add a static import and handler entry in `src/runtime/dispatcher.js`.
3. Add the JSON Schema tool definition to `getToolDefinitions()` in `src/runtime/orchestrator.js`.
4. The handler must return `{ success, data?, error? }` and must not call `app.doScript()` itself — the dispatcher wraps it.

## External dependencies

- `indesign` and `uxp` are UXP host modules provided at runtime — they're declared as Webpack externals, not npm packages.
- The only npm runtime dependencies are `react` and `react-dom`.
- Adapter logic uses the built-in UXP `fetch()`. No axios, node-fetch, or other HTTP libraries.

## Testing

- **Jest** runs adapter and context-builder tests outside InDesign against mocked DOM objects.
- InDesign-dependent behavior is tested manually in the UXP Developer Tool. See `PLAN.md` Section 10 for the test matrix.
- Confirm undo integrity after every write-tool change: Ctrl+Z should revert exactly the AI edit.

## Deployment

`npm run package` produces a `lm-design-<version>.ccx` file in the project root. This is a ZIP archive with plugin files at the root — double-click it to install into InDesign via Creative Cloud, or use the `UnifiedPluginInstallerAgent` CLI. The packaging script lives in `scripts/package-ccx.js`. Primary distribution is the Adobe Marketplace; direct `.ccx` download is secondary. See `PLAN.md` Sections 11-12 for full details.
