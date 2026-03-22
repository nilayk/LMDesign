import React, { useState, useRef, useCallback } from "react";
import ChatPanel from "./components/ChatPanel";
import SettingsPanel from "./components/SettingsPanel";
import StatusBar from "./components/StatusBar";
import { UI, ERRORS } from "./strings";
import { loadSettings } from "./runtime/storage";
import { sendMessage, cancelRequest } from "./runtime/orchestrator";
import "./app.css";

export default function App() {
  const [tab, setTab] = useState("chat");
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState(UI.STATUS_IDLE);
  const [busy, setBusy] = useState(false);
  const [tokenUsage, setTokenUsage] = useState(null);
  const settingsRef = useRef(null);
  const msgIdRef = useRef(0);
  const nextId = () => { msgIdRef.current += 1; return msgIdRef.current; };

  const handleSend = useCallback(async (text) => {
    if (!text.trim() || busy) return;

    const userMsg = { id: nextId(), role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);
    setStatus(UI.STATUS_THINKING);

    try {
      const settings = settingsRef.current ?? (await loadSettings());
      settingsRef.current = settings;

      const { assistantText, inputTokens, outputTokens } = await sendMessage(
        [...messages, userMsg],
        settings,
        (toolStatus) => setStatus(toolStatus),
      );

      setMessages((prev) => [
        ...prev,
        { id: nextId(), role: "assistant", content: assistantText },
      ]);
      if (inputTokens != null || outputTokens != null) {
        setTokenUsage({ inputTokens, outputTokens });
      }
    } catch (err) {
      if (err.name === "AbortError") {
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: "system", content: ERRORS.CANCELLED },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: "error", content: err.message },
        ]);
      }
    } finally {
      setBusy(false);
      setStatus(UI.STATUS_IDLE);
    }
  }, [messages, busy]);

  const handleStop = useCallback(() => {
    cancelRequest();
  }, []);

  const handleSettingsSaved = useCallback(() => {
    settingsRef.current = null;
  }, []);

  return (
    <div className="app">
      <div className="tab-bar">
        <button
          className={`tab-btn ${tab === "chat" ? "active" : ""}`}
          onClick={() => setTab("chat")}
        >
          {UI.TAB_CHAT}
        </button>
        <button
          className={`tab-btn ${tab === "settings" ? "active" : ""}`}
          onClick={() => setTab("settings")}
        >
          {UI.TAB_SETTINGS}
        </button>
      </div>

      <div className="tab-content">
        {tab === "chat" ? (
          <ChatPanel
            messages={messages}
            onSend={handleSend}
            onStop={handleStop}
            busy={busy}
          />
        ) : (
          <SettingsPanel onSaved={handleSettingsSaved} />
        )}
      </div>

      <StatusBar status={status} tokenUsage={tokenUsage} />
    </div>
  );
}
