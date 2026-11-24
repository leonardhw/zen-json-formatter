import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EditorView } from "@codemirror/view";
import { JsonEditor } from "./JsonEditor";
import type { EditorZoomCommand } from "./editorZoom";

const focus = vi.fn();
const dispatch = vi.fn();
const view = {
  focus,
  dispatch,
  state: { doc: { length: 20 } },
};
let latestBasicSetup: { foldGutter?: boolean } | undefined;
let latestExtensions: readonly unknown[] = [];

vi.mock("@uiw/react-codemirror", () => ({
  default: ({
    basicSetup,
    extensions,
    onCreateEditor,
  }: {
    basicSetup?: { foldGutter?: boolean };
    extensions?: readonly unknown[];
    onCreateEditor?: (created: typeof view) => void;
  }) => {
    latestBasicSetup = basicSetup;
    latestExtensions = extensions ?? [];
    onCreateEditor?.(view);
    return <div aria-label="Mock CodeMirror" />;
  },
}));

describe("JsonEditor", () => {
  it("focuses the CodeMirror view as soon as an auto-focused editor is created", () => {
    render(<JsonEditor autoFocus value="" />);

    expect(focus).toHaveBeenCalled();
  });

  it("replaces the default fold gutter and configures editor-only font scaling", () => {
    const theme = vi.spyOn(EditorView, "theme");
    render(<JsonEditor fontScale={120} value="{}" />);

    // The Zen fold gutter (hover chevrons, `{…} 4 keys` placeholders) replaces basicSetup's.
    expect(latestBasicSetup?.foldGutter).toBe(false);
    expect(latestExtensions.length).toBeGreaterThan(0);
    expect(theme).toHaveBeenCalledWith({
      ".cm-content, .cm-gutters": { fontSize: "120%" },
    });
    theme.mockRestore();
  });

  it.each([
    ["=", "increase"],
    ["+", "increase"],
    ["-", "decrease"],
    ["0", "reset"],
  ] as const)("maps Ctrl/Cmd %s while the editor is focused", (key, expected) => {
    const onZoomCommand = vi.fn<(command: EditorZoomCommand) => void>();
    const handlers = vi.spyOn(EditorView, "domEventHandlers");
    render(<JsonEditor value="{}" onZoomCommand={onZoomCommand} />);
    const keydown = handlers.mock.calls
      .map(([configured]) => configured.keydown)
      .find((handler) => handler !== undefined)!;
    const preventDefault = vi.fn();

    expect(keydown({ key, ctrlKey: true, metaKey: false, altKey: false, preventDefault } as unknown as KeyboardEvent,
      {} as never)).toBe(true);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(onZoomCommand).toHaveBeenCalledWith(expected);
    handlers.mockRestore();
  });
});
