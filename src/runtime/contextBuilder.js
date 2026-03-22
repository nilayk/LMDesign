const MAX_PREVIEW_CHARS = 300;
const MAX_ITEMS = 80;
const MAX_PAYLOAD_CHARS = 32000;

let app;
try {
  app = require("indesign").app;
} catch {
  app = null;
}

export function buildDocumentContext() {
  if (!app || !app.activeDocument) return null;

  const doc = app.activeDocument;
  const spread = doc.layoutWindows.length > 0
    ? doc.layoutWindows[0].activeSpread
    : doc.spreads[0];

  const context = {
    documentName: doc.name,
    pageCount: doc.pages.length,
    currentSpreadIndex: spreadIndex(doc, spread),
    units: unitLabel(doc.viewPreferences.horizontalMeasurementUnits),
    selection: serializeSelection(doc.selection),
    availableParagraphStyles: doc.paragraphStyles.everyItem().getElements().map((s) => s.name),
    availableCharacterStyles: doc.characterStyles.everyItem().getElements().map((s) => s.name),
    availableLayers: doc.layers.everyItem().getElements().map((l) => ({
      name: l.name,
      visible: l.visible,
      locked: l.locked,
    })),
  };

  return enforcePayloadLimit(context);
}

function spreadIndex(doc, spread) {
  const spreads = doc.spreads.everyItem().getElements();
  for (let i = 0; i < spreads.length; i++) {
    if (spreads[i].id === spread.id) return i;
  }
  return 0;
}

function unitLabel(unit) {
  const map = { 2054188905: "pt", 2053729892: "mm", 2053729891: "in", 2054187384: "px" };
  return map[unit] || "pt";
}

function serializeSelection(selection) {
  if (!selection || selection.length === 0) return [];

  const items = [];
  for (const item of selection) {
    if (items.length >= MAX_ITEMS) break;
    const entry = serializePageItem(item);
    if (entry) items.push(entry);
  }
  return items;
}

function serializePageItem(item) {
  try {
    const entry = {
      id: String(item.id),
      type: item.constructor.name,
      label: item.label || "",
      geometricBounds: item.geometricBounds,
    };

    if (item.constructor.name === "TextFrame") {
      const story = item.parentStory;
      entry.contentPreview = truncate(story.contents, MAX_PREVIEW_CHARS);
      entry.storyId = String(story.id);
      try {
        entry.paragraphStyleName = item.paragraphs[0]?.appliedParagraphStyle?.name || "";
      } catch { /* empty frame */ }
      const visible = item.contents?.length || 0;
      const total = story.contents?.length || 0;
      if (total > visible) {
        entry.oversetChars = total - visible;
      }
    }

    return entry;
  } catch {
    return null;
  }
}

function truncate(str, max) {
  if (!str || str.length <= max) return str || "";
  return str.slice(0, max - 1) + "\u2026";
}

function enforcePayloadLimit(context) {
  let json = JSON.stringify(context);
  if (json.length <= MAX_PAYLOAD_CHARS) return context;

  if (context.selection.length > 40) {
    const originalCount = context.selection.length;
    context.selection = context.selection.slice(0, 40);
    context.selection.push({ _truncated: true, totalCount: originalCount });
  }

  json = JSON.stringify(context);
  if (json.length <= MAX_PAYLOAD_CHARS) return context;

  for (const item of context.selection) {
    delete item.contentPreview;
  }

  return context;
}
