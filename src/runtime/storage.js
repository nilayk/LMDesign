/**
 * SecureStorage wrappers for plugin credentials and settings.
 *
 * In the UXP runtime, `secureStorage` is imported from the "uxp" module.
 * Outside UXP (tests, browser), a localStorage shim is used.
 */

let secureStorage;
try {
  const uxp = require("uxp");
  secureStorage = uxp.storage.secureStorage;
} catch {
  // Fallback for environments without UXP (unit tests, development outside InDesign)
  secureStorage = {
    async getItem(key) {
      return localStorage.getItem(key);
    },
    async setItem(key, value) {
      localStorage.setItem(key, value);
    },
    async removeItem(key) {
      localStorage.removeItem(key);
    },
  };
}

const STORAGE_KEY = "lm-design-settings";

export const PROVIDER_PRESETS = {
  anthropic: {
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-sonnet-4-6",
  },
  openai: {
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o",
  },
  "openai-compatible": {
    baseUrl: "http://localhost:11434/v1",
    defaultModel: "llama3",
  },
};

const DEFAULTS = {
  provider: "anthropic",
  apiKey: "",
  modelName: PROVIDER_PRESETS.anthropic.defaultModel,
  baseUrl: PROVIDER_PRESETS.anthropic.baseUrl,
  temperature: 0.3,
  maxTokens: 4096,
};

export async function loadSettings() {
  try {
    const raw = await secureStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
    return { ...DEFAULTS, ...parsed };
  } catch {
    return { ...DEFAULTS };
  }
}

export async function saveSettings(settings) {
  const payload = JSON.stringify({
    provider: settings.provider,
    apiKey: settings.apiKey,
    modelName: settings.modelName,
    baseUrl: settings.baseUrl,
    temperature: settings.temperature,
    maxTokens: settings.maxTokens,
  });
  await secureStorage.setItem(STORAGE_KEY, payload);
}

export async function clearSettings() {
  await secureStorage.removeItem(STORAGE_KEY);
}
