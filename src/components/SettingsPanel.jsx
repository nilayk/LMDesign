import React, { useState, useEffect, useCallback } from "react";
import { UI } from "../strings";
import { loadSettings, saveSettings, PROVIDER_PRESETS } from "../runtime/storage";
import { testConnection } from "../runtime/orchestrator";

const PROVIDERS = [
  { value: "anthropic", label: "Anthropic Claude" },
  { value: "openai", label: "OpenAI" },
  { value: "openai-compatible", label: "OpenAI-Compatible (Ollama / LM Studio)" },
];

export default function SettingsPanel({ onSaved }) {
  const [provider, setProvider] = useState("anthropic");
  const [apiKey, setApiKey] = useState("");
  const [modelName, setModelName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [temperature, setTemperature] = useState(0.3);
  const [maxTokens, setMaxTokens] = useState(4096);
  const [message, setMessage] = useState(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    loadSettings().then((s) => {
      if (s) {
        setProvider(s.provider || "anthropic");
        setApiKey(s.apiKey || "");
        setModelName(s.modelName || "");
        setBaseUrl(s.baseUrl || "");
        setTemperature(s.temperature ?? 0.3);
        setMaxTokens(s.maxTokens ?? 4096);
      }
    });
  }, []);

  const applyPreset = useCallback(
    (prov) => {
      setProvider(prov);
      const preset = PROVIDER_PRESETS[prov];
      if (preset) {
        setBaseUrl(preset.baseUrl);
        setModelName(preset.defaultModel);
      }
    },
    [],
  );

  const handleSave = useCallback(async () => {
    const settings = { provider, apiKey, modelName, baseUrl, temperature, maxTokens };
    await saveSettings(settings);
    setMessage({ type: "success", text: UI.SETTINGS_SAVED });
    onSaved?.();
  }, [provider, apiKey, modelName, baseUrl, temperature, maxTokens, onSaved]);

  const handleTest = useCallback(async () => {
    setTesting(true);
    setMessage({ type: "success", text: UI.SETTINGS_TESTING });
    try {
      const result = await testConnection({ provider, apiKey, modelName, baseUrl, temperature, maxTokens });
      if (result.toolSupport) {
        setMessage({ type: "success", text: UI.SETTINGS_TEST_OK });
      } else if (result.connected) {
        setMessage({ type: "error", text: UI.SETTINGS_TEST_NO_TOOLS });
      } else {
        setMessage({ type: "error", text: `${UI.SETTINGS_TEST_FAIL} ${result.error || ""}` });
      }
    } catch (err) {
      setMessage({ type: "error", text: `${UI.SETTINGS_TEST_FAIL} ${err.message}` });
    } finally {
      setTesting(false);
    }
  }, [provider, apiKey, modelName, baseUrl, temperature, maxTokens]);

  return (
    <div className="settings-panel">
      <div className="settings-field">
        <label>{UI.SETTINGS_PROVIDER}</label>
        <select value={provider} onChange={(e) => applyPreset(e.target.value)}>
          {PROVIDERS.map((p) => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
      </div>

      <div className="settings-field">
        <label>{UI.SETTINGS_API_KEY}</label>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={provider === "openai-compatible" ? "Optional for local models" : "Required"}
        />
      </div>

      <div className="settings-field">
        <label>{UI.SETTINGS_MODEL}</label>
        <input
          type="text"
          value={modelName}
          onChange={(e) => setModelName(e.target.value)}
        />
      </div>

      <div className="settings-field">
        <label>{UI.SETTINGS_BASE_URL}</label>
        <input
          type="text"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
        />
      </div>

      <div className="settings-field">
        <label>{UI.SETTINGS_TEMPERATURE} ({temperature})</label>
        <input
          type="range"
          min="0"
          max="1"
          step="0.1"
          value={temperature}
          onChange={(e) => setTemperature(parseFloat(e.target.value))}
        />
      </div>

      <div className="settings-field">
        <label>{UI.SETTINGS_MAX_TOKENS}</label>
        <input
          type="number"
          min="256"
          max="32768"
          step="256"
          value={maxTokens}
          onChange={(e) => setMaxTokens(parseInt(e.target.value, 10) || 4096)}
        />
      </div>

      <div className="settings-actions">
        <button className="btn-primary" onClick={handleSave}>{UI.SETTINGS_SAVE}</button>
        <button className="btn-secondary" onClick={handleTest} disabled={testing}>
          {testing ? UI.SETTINGS_TESTING : UI.SETTINGS_TEST}
        </button>
      </div>

      {message && (
        <div className={`settings-message ${message.type}`}>{message.text}</div>
      )}
    </div>
  );
}
