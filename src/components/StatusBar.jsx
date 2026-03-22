import React from "react";

export default function StatusBar({ status, tokenUsage }) {
  const tokenLabel =
    tokenUsage && (tokenUsage.inputTokens != null || tokenUsage.outputTokens != null)
      ? `In: ${tokenUsage.inputTokens ?? "—"}  Out: ${tokenUsage.outputTokens ?? "—"}`
      : null;

  return (
    <div className="status-bar">
      <span>{status}</span>
      {tokenLabel && <span>{tokenLabel}</span>}
    </div>
  );
}
