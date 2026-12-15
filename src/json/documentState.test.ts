import { describe, expect, it } from "vitest";
import {
  createJsonDocument,
  editJsonDocument,
  getJsonDocumentText,
  prettifyJsonDocument,
  setJsonDocumentView,
  sortJsonDocument,
} from "./documentState";
import { sortKeysAscending, sortKeysDescending } from "./serializeJson";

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

describe("smart view and sorting", () => {
  it("renders the smart view from the original and keeps edits canonical", () => {
    const document = setJsonDocumentView(createJsonDocument('{"a":[1,2],"b":{"c":1}}'), "smart");
    expect(document.view).toBe("smart");
    expect(getJsonDocumentText(document)).toBe('{\n  "a": [1, 2],\n  "b": { "c": 1 }\n}');
    expect(editJsonDocument(document, "{}")).toMatchObject({ original: "{}", formatted: "{}", view: "smart" });
  });

  it("sorts keys in the active layout and makes the result the new source", () => {
    const sorted = sortJsonDocument(createJsonDocument('{"b":1,"a":{"z":1,"y":2}}'), sortKeysAscending);
    expect(sorted).toMatchObject({ view: "formatted", error: null });
    expect(getJsonDocumentText(sorted)).toBe('{\n  "a": {\n    "y": 2,\n    "z": 1\n  },\n  "b": 1\n}');
    expect(sorted.original).toBe(sorted.formatted);

    const minified = sortJsonDocument(setJsonDocumentView(createJsonDocument('{"b":1,"a":2}'), "minified"), sortKeysDescending);
    expect(getJsonDocumentText(minified)).toBe('{"b":1,"a":2}');
    const smart = sortJsonDocument(setJsonDocumentView(createJsonDocument('{"b":1,"a":2}'), "smart"), sortKeysAscending);
    expect(getJsonDocumentText(smart)).toBe('{ "a": 2, "b": 1 }');
  });

  it("sorts from the Original view by switching to Formatted, and leaves invalid JSON alone", () => {
    const original = setJsonDocumentView(createJsonDocument('{"b":1,"a":2}'), "original");
    expect(sortJsonDocument(original, sortKeysAscending).view).toBe("formatted");
    const broken = sortJsonDocument(createJsonDocument("{oops"), sortKeysAscending);
    expect(broken.error).toBeInstanceOf(Error);
    expect(broken.original).toBe("{oops");
    expect(sortJsonDocument(createJsonDocument(""), sortKeysAscending)).toMatchObject({ original: "" });
  });
});
