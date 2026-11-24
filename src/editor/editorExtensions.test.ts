import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { describe, expect, it } from "vitest";
import { diffMarking, errorMarking, errorTokenRange, setDiffMarks, setErrorMark } from "./editorExtensions";

describe("errorTokenRange", () => {
  it("covers the string, word or single character at a one-based column", () => {
    const line = '    "roles": [';
    expect(errorTokenRange(line, 5)).toEqual({ from: 4, to: 11 });
    expect(errorTokenRange('  "a\\"b" x', 3)).toEqual({ from: 2, to: 8 });
    expect(errorTokenRange("  truex,", 3)).toEqual({ from: 2, to: 7 });
    expect(errorTokenRange("  -12.5e3]", 3)).toEqual({ from: 2, to: 9 });
    expect(errorTokenRange("  }", 3)).toEqual({ from: 2, to: 3 });
  });

  it("falls back to the last character when the column is past the end", () => {
    expect(errorTokenRange('  "a": 1', 40)).toEqual({ from: 7, to: 8 });
    expect(errorTokenRange("", 1)).toBeNull();
  });
});

describe("errorMarking", () => {
  it("marks the error line, underlines the bad token and flags the gutter", () => {
    const doc = '{\n  "a": 1\n  "b": 2\n}';
    const view = new EditorView({ state: EditorState.create({ doc, extensions: errorMarking }) });
    view.dispatch({ effects: setErrorMark.of({ line: 3, column: 3 }) });

    const line = view.dom.querySelector(".cm-error-line");
    expect(line?.textContent).toBe('  "b": 2');
    expect(view.dom.querySelector(".cm-error-token")?.textContent).toBe('"b"');

    view.dispatch({ effects: setErrorMark.of(null) });
    expect(view.dom.querySelector(".cm-error-line")).toBeNull();
    view.destroy();
  });

  it("drops the marks once the text changes", () => {
    const view = new EditorView({ state: EditorState.create({ doc: "{\n  x\n}", extensions: errorMarking }) });
    view.dispatch({ effects: setErrorMark.of({ line: 2, column: 3 }) });
    view.dispatch({ changes: { from: 0, insert: " " } });
    expect(view.dom.querySelector(".cm-error-line")).toBeNull();
    view.destroy();
  });
});

describe("diffMarking", () => {
  it("colours every line of a marked value and outlines the selected one", () => {
    const doc = '{\n  "a": [\n    1\n  ],\n  "b": 2\n}';
    const view = new EditorView({ state: EditorState.create({ doc, extensions: diffMarking }) });
    const a = { from: doc.indexOf('"a"'), to: doc.indexOf("],") + 1, kind: "removed", selected: true };
    const b = { from: doc.indexOf('"b"'), to: doc.indexOf("2") + 1, kind: "value", selected: false };
    view.dispatch({ effects: setDiffMarks.of([a, b]) });

    const lines = [...view.dom.querySelectorAll(".cm-line")].map((line) => line.className.replace("cm-line", "").trim());
    expect(lines).toEqual([
      "",
      "cm-diff-line cm-diff-line--removed cm-diff-line--selected cm-diff-line--selected-first",
      "cm-diff-line cm-diff-line--removed cm-diff-line--selected",
      "cm-diff-line cm-diff-line--removed cm-diff-line--selected cm-diff-line--selected-last",
      "cm-diff-line cm-diff-line--value",
      "",
    ]);
    view.destroy();
  });
});
