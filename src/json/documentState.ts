import { formatJson } from "./formatJson";

export type JsonDocumentView = "original" | "formatted" | "minified";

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
  const result = formatJson(document.original, view === "minified" ? 0 : 2);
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
