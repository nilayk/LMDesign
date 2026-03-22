import React, { useState, useRef, useCallback } from "react";
import { UI } from "../strings";

export default function InputBar({ onSend, onStop, busy }) {
  const [text, setText] = useState("");
  const textareaRef = useRef(null);

  const submit = useCallback(() => {
    if (text.trim()) {
      onSend(text);
      setText("");
      if (textareaRef.current) textareaRef.current.style.height = "auto";
    }
  }, [text, onSend]);

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submit();
      }
    },
    [submit],
  );

  const handleInput = useCallback(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 120) + "px";
    }
  }, []);

  return (
    <div className="input-bar">
      <textarea
        ref={textareaRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        onInput={handleInput}
        placeholder={UI.CHAT_PLACEHOLDER}
        rows={1}
        disabled={busy}
      />
      {busy ? (
        <button className="stop-btn" onClick={onStop}>
          {UI.CHAT_STOP}
        </button>
      ) : (
        <button onClick={submit} disabled={!text.trim()}>
          {UI.CHAT_SEND}
        </button>
      )}
    </div>
  );
}
