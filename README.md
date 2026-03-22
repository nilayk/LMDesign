# LM Design

AI-powered UXP plugin for Adobe InDesign. Chat with an LLM to edit text, manipulate layout, and apply styles — directly inside InDesign with zero backend infrastructure.

The plugin calls LLM APIs (Anthropic Claude, OpenAI, or any OpenAI-compatible endpoint like Ollama and LM Studio) from the UXP runtime, parses tool-call responses, and executes them against the InDesign DOM. Credentials are stored in UXP `SecureStorage`. Nothing leaves the plugin except the requests you explicitly send to your chosen provider.

## Prerequisites

- **Adobe InDesign 2023 (v18.0)** or later
- At least one LLM provider configured:
  - [Anthropic API key](https://console.anthropic.com/) for Claude, or
  - [OpenAI API key](https://platform.openai.com/api-keys) for GPT models, or
  - [Ollama](https://ollama.com/) / [LM Studio](https://lmstudio.ai/) running locally (no API key required)

## Install from .ccx file

The fastest way to install. No Node.js or build tools needed.

1. Download (or build) the `lm-design-1.0.0.ccx` file.
2. **Double-click** the `.ccx` file. Creative Cloud will prompt you to install the plugin.
3. Accept the third-party plugin warning (you wrote it, or you trust the source).
4. Open InDesign. The **LM Design** panel is available under **Window > LM Design**.

Alternatively, install from the command line using the Creative Cloud Unified Plugin Installer Agent:

**Windows:**
```
"C:\Program Files\Common Files\Adobe\Adobe Desktop Common\RemoteComponents\UPI\UnifiedPluginInstallerAgent\UnifiedPluginInstallerAgent.exe" /install "C:\path\to\lm-design-1.0.0.ccx"
```

**macOS:**
```
/Library/Application\ Support/Adobe/Adobe\ Desktop\ Common/RemoteComponents/UPI/UnifiedPluginInstallerAgent/UnifiedPluginInstallerAgent --install /path/to/lm-design-1.0.0.ccx
```

## Building from source

Requires **Node.js 18+** and **npm 10+**.

```bash
git clone <repo-url> "LM Design"
cd "LM Design"
npm install
```

### Build and package the .ccx

```bash
npm run package
```

This runs a production Webpack build and then packages `dist/` into `lm-design-<version>.ccx` in the project root. Double-click the resulting file to install.

To build without packaging:

```bash
npm run build
```

### Development workflow

For iterative development, use the watch build and the [UXP Developer Tool](https://creativecloud.adobe.com/apps/download/uxp-developer-tools) (UDT) to sideload:

```bash
npm run dev
```

1. Open **InDesign** and the **UXP Developer Tool**.
2. In UDT, click **Add Plugin** and select `dist/manifest.json`.
3. Click **...** > **Load** to sideload the plugin.
4. The **LM Design** panel appears in InDesign. Dock it wherever you like.

After each code change, click **Reload** in UDT. If you change `manifest.json`, fully **Unload** then **Load** the plugin.

## Configuration

Open the **Settings** tab in the LM Design panel:

1. **Provider** — pick Anthropic Claude, OpenAI, or OpenAI-Compatible (Ollama / LM Studio). The base URL and model name auto-fill with sensible defaults.
2. **API Key** — paste your key. For local models (Ollama, LM Studio), leave this blank.
3. **Model** — the model identifier sent to the provider (e.g. `claude-sonnet-4-6`, `gpt-4o`, `llama3`).
4. **Base URL** — the full API base URL including `/v1`. Defaults are pre-filled per provider. Override for custom endpoints.
5. **Temperature** — controls randomness (default 0.3, good for editing tasks).
6. **Max Tokens** — maximum response length (default 4096).

Click **Save** to persist settings in encrypted UXP SecureStorage. Click **Test Connection** to verify the endpoint is reachable and the model supports tool calling.

### Provider quick reference

| Provider | Base URL | API Key | Recommended model |
|---|---|---|---|
| Anthropic Claude | `https://api.anthropic.com/v1` | Required | `claude-sonnet-4-6` |
| OpenAI | `https://api.openai.com/v1` | Required | `gpt-4o` |
| Ollama | `http://localhost:11434/v1` | None | `llama3.1` |
| LM Studio | `http://localhost:1234/v1` | None | Depends on loaded model |

## Usage

1. Open a document in InDesign.
2. Switch to the **Chat** tab in the LM Design panel.
3. Type a natural-language instruction and press **Enter** (or click **Send**).

Example prompts:

- "Rewrite this headline to be punchier"
- "Move the logo to the top-right corner of the page"
- "Apply the Subhead style to every paragraph that starts with a number"
- "Increase the leading by 2pt on all body text"

The AI reads your document state, calls the appropriate tools, and applies changes. Every edit is wrapped in an undo group — press **Ctrl+Z** / **Cmd+Z** to revert any AI action.

Click **Stop** to cancel a request in progress.

## Project structure

```
LM Design/
├── manifest.json               # UXP plugin manifest (permissions, entry points)
├── package.json                # npm dependencies and scripts
├── webpack.config.js           # Webpack 5 build configuration
├── scripts/
│   └── package-ccx.js          # Packages dist/ into a .ccx installer
├── dist/                       # Compiled plugin (load this in UDT)
├── icons/                      # Plugin icons (24x24, 48x48)
└── src/
    ├── index.html              # HTML shell
    ├── index.jsx               # React entry point
    ├── App.jsx                 # Tab router (Chat / Settings)
    ├── app.css                 # Global styles
    ├── strings.js              # All user-facing strings (i18n-ready)
    ├── components/
    │   ├── ChatPanel.jsx       # Message list + input bar
    │   ├── MessageBubble.jsx   # Individual message renderer
    │   ├── InputBar.jsx        # Text area + Send/Stop button
    │   ├── SettingsPanel.jsx   # Provider, key, model config UI
    │   └── StatusBar.jsx       # Connection status + token counts
    ├── runtime/
    │   ├── orchestrator.js     # LLM request loop (context -> API -> tools -> response)
    │   ├── contextBuilder.js   # Serializes InDesign DOM into DocumentContext
    │   ├── dispatcher.js       # Routes tool calls to handler functions
    │   ├── storage.js          # SecureStorage get/set/clear wrappers
    │   └── tools/              # Tool handler implementations (Phase 1+)
    └── adapters/
        ├── AnthropicAdapter.js # Anthropic Messages API format
        └── OpenAIAdapter.js    # OpenAI Chat Completions format (Ollama-compatible)
```

## npm scripts

| Command | Description |
|---|---|
| `npm run dev` | Webpack development build with file watching |
| `npm run build` | Webpack production build (minified, no sourcemaps) |
| `npm run package` | Production build + package into `.ccx` installer |
| `npm run package:only` | Package `dist/` into `.ccx` (skips rebuild) |
| `npm test` | Run Jest unit tests |

## Running tests

```bash
npm test
```

Runs Jest unit tests for adapter formatting, context builder serialization, and dispatcher routing. InDesign-dependent tests are manual — see [PLAN.md](PLAN.md) Section 10 for the test matrix.

## Architecture

The plugin is fully serverless — there is no backend, proxy, or server. The UXP runtime calls LLM APIs directly via `fetch()`, parses tool-call responses through a provider adapter layer, and dispatches tool handlers that mutate the InDesign DOM inside `app.doScript()` undo groups.

```
User prompt
  → DocumentContext built from InDesign DOM
  → Adapter formats request for Anthropic or OpenAI
  → fetch() to provider API
  → Parse response, extract tool calls
  → Dispatch tool handlers (InDesign DOM mutations)
  → Loop until LLM returns end_turn (max 10 iterations)
  → Final summary rendered in chat panel
```

See [PLAN.md](PLAN.md) for the full technical specification, tool schemas, phased roadmap, and design decisions.

## Privacy

- No data is sent to the plugin developer. There is no vendor backend.
- All API calls go directly to the endpoint you configure.
- API keys are stored in encrypted UXP SecureStorage, never in plaintext.
- No analytics, telemetry, or crash reporting.

## License

Copyright Amaltaas Studio LLC. All rights reserved.
