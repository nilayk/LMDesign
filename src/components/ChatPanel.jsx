import React, { useRef, useEffect } from "react";
import MessageBubble from "./MessageBubble";
import InputBar from "./InputBar";
import { UI } from "../strings";

export default function ChatPanel({ messages, onSend, onStop, busy }) {
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  return (
    <div className="chat-panel">
      <div
        className="message-list"
        ref={listRef}
        data-empty={UI.CHAT_WELCOME}
      >
        {messages.map((msg) => (
          <MessageBubble key={msg.id} role={msg.role} content={msg.content} />
        ))}
      </div>
      <InputBar onSend={onSend} onStop={onStop} busy={busy} />
    </div>
  );
}
