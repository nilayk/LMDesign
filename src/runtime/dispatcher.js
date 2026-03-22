let indesign;
try {
  indesign = require("indesign");
} catch {
  indesign = null;
}

const handlers = {};

export async function dispatch(toolCall) {
  const handler = handlers[toolCall.toolName];
  if (!handler) {
    return { success: false, error: `Unknown tool: ${toolCall.toolName}` };
  }

  if (!indesign) {
    return { success: false, error: "InDesign scripting API is not available." };
  }

  const { app, ScriptLanguage, UndoModes } = indesign;
  const doc = app.activeDocument;
  if (!doc) {
    return { success: false, error: "No document is open in InDesign." };
  }

  try {
    const result = app.doScript(
      () => handler(toolCall.parameters, doc),
      ScriptLanguage.JAVASCRIPT,
      undefined,
      UndoModes.ENTIRE_SCRIPT,
      `AI Agent: ${toolCall.toolName}`,
    );
    return { success: true, data: result };
  } catch (err) {
    return { success: false, error: err.message };
  }
}
