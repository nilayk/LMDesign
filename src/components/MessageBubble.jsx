import React from "react";

const ROLE_CLASS = {
  user: "msg msg--user",
  assistant: "msg msg--assistant",
  system: "msg msg--system",
  error: "msg msg--error",
};

export default function MessageBubble({ role, content }) {
  return <div className={ROLE_CLASS[role] || "msg msg--assistant"}>{content}</div>;
}
