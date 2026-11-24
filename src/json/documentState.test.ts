import { describe, expect, it } from "vitest";
import {
  createJsonDocument,
  editJsonDocument,
  getJsonDocumentText,
  prettifyJsonDocument,
  setJsonDocumentView,
} from "./documentState";

describe("JSON document state", () => {
  it("preserves canonical source and exposes the active text", () => {
    const document = createJsonDocument('{"ok":true}');
    expect(document.original).toBe('{"ok":true}');
    expect(getJsonDocumentText(document)).toBe('{\n  "ok": true\n}');
    expect(getJsonDocumentText(setJsonDocumentView(document, "original"))).toBe('{"ok":true}');
  });

  it("edits original by invalidating formatted output", () => {
    const edited = editJsonDocument(
      setJsonDocumentView(createJsonDocument('{"ok":true}'), "original"),
      '{"ok": false}',
    );
    expect(edited).toMatchObject({
      original: '{"ok": false}', formatted: null, view: "original", error: null,
    });
  });

  it("promotes formatted edits to canonical text without reformatting", () => {
    const edited = editJsonDocument(createJsonDocument('{"ok":true}'), '{\n "ok": false\n}');
    expect(edited).toMatchObject({
      original: '{\n "ok": false\n}', formatted: '{\n "ok": false\n}', view: "formatted", error: null,
    });
  });

  it("regenerates formatted text after switching away and back", () => {
    const typed = editJsonDocument(createJsonDocument('{"ok":true}'), '{\n "ok": false\n}');
    const original = setJsonDocumentView(typed, "original");
    const formatted = setJsonDocumentView(original, "formatted");
    expect(formatted.formatted).toBe('{\n  "ok": false\n}');
    expect(formatted.view).toBe("formatted");
  });

  it("minifies canonical source and keeps minified edits exact", () => {
    const minified = setJsonDocumentView(createJsonDocument('{\n  "ok": true\n}'), "minified");
    expect(minified).toMatchObject({ formatted: '{"ok":true}', view: "minified", error: null });
    expect(getJsonDocumentText(minified)).toBe('{"ok":true}');

    const edited = editJsonDocument(minified, '{"ok": false}');
    expect(edited).toMatchObject({
      original: '{"ok": false}', formatted: '{"ok": false}', view: "minified", error: null,
    });
    expect(getJsonDocumentText(setJsonDocumentView(edited, "minified"))).toBe('{"ok":false}');
  });

  it("keeps invalid sources in original when minifying", () => {
    const invalid = setJsonDocumentView(
      editJsonDocument(setJsonDocumentView(createJsonDocument(), "original"), '{"ok": }'),
      "minified",
    );
    expect(invalid.view).toBe("original");
    expect(invalid.error).toBeInstanceOf(Error);
  });

  it("keeps invalid and empty sources in original", () => {
    const invalid = setJsonDocumentView(
      editJsonDocument(setJsonDocumentView(createJsonDocument('{"ok":true}'), "original"), '{"ok": }'),
      "formatted",
    );
    expect(invalid.view).toBe("original");
    expect(invalid.error).toBeInstanceOf(Error);
    expect(setJsonDocumentView(createJsonDocument(), "formatted").view).toBe("original");
  });

  it("explicitly prettifies canonical source", () => {
    const source = editJsonDocument(createJsonDocument(), '{"ok":false}');
    expect(prettifyJsonDocument(source)).toMatchObject({
      original: '{"ok":false}', formatted: '{\n  "ok": false\n}', view: "formatted",
    });
  });
});
