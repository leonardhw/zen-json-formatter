import { formatJson, formatJsonLayout } from "./formatJson";
import type { SerializeOptions } from "./serializeJson";

export type JsonDocumentView = "original" | "formatted" | "smart" | "minified";

export interface JsonDocumentState {
  original: string;
  // Rendered text for the active non-original view (formatted or minified).
  formatted: string | null;
  view: JsonDocumentView;
  error: Error | null;
}

export function getJsonDocumentText(document: JsonDocumentState): string {
  return document.view !== "original" && document.formatted !== null
    ? document.formatted
    : document.original;
}

export function createJsonDocument(source = ""): JsonDocumentState {
  return prettifyJsonDocument({ original: source, formatted: null, view: "original", error: null });
}

export function editJsonDocument(document: JsonDocumentState, text: string): JsonDocumentState {
  if (document.view !== "original") {
    return { original: text, formatted: text, view: document.view, error: null };
  }
  return { original: text, formatted: null, view: "original", error: null };
}

function renderJsonDocument(
  document: JsonDocumentState,
  view: Exclude<JsonDocumentView, "original">,
): JsonDocumentState {
  const result = view === "smart"
    ? formatJsonLayout(document.original, { layout: "smart" })
    : formatJson(document.original, view === "minified" ? 0 : 2);
  if (result.status === "empty") {
    return { original: "", formatted: null, view: "original", error: null };
  }
  if (result.status === "invalid") {
    return { ...document, formatted: null, view: "original", error: result.error };
  }
  return { ...document, formatted: result.formatted, view, error: null };
}

export function prettifyJsonDocument(document: JsonDocumentState): JsonDocumentState {
  return renderJsonDocument(document, "formatted");
}

export function setJsonDocumentView(
  document: JsonDocumentState,
  view: JsonDocumentView,
): JsonDocumentState {
  if (view === "original") return { ...document, view: "original", error: null };
  return renderJsonDocument({ ...document, formatted: null, view: "original" }, view);
}

/**
 * Rewrites the document with its object keys sorted (every depth). It keeps the active layout;
 * from Original it switches to Formatted. Invalid JSON is left alone and reports the error.
 */
export function sortJsonDocument(
  document: JsonDocumentState,
  keyOrder: NonNullable<SerializeOptions["keyOrder"]>,
): JsonDocumentState {
  const view = document.view === "original" ? "formatted" : document.view;
  const result = formatJsonLayout(document.original, {
    layout: view === "minified" ? "minified" : view === "smart" ? "smart" : "pretty",
    keyOrder,
  });
  if (result.status === "empty") return document;
  if (result.status === "invalid") return { ...document, formatted: null, view: "original", error: result.error };
  return { original: result.formatted, formatted: result.formatted, view, error: null };
}
