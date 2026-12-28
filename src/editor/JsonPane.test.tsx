import {
  forwardRef,
  useImperativeHandle,
  type ChangeEvent,
} from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createJsonDocument, editJsonDocument } from "../json/documentState";
import { JsonPane } from "./JsonPane";
import type { JsonEditorHandle, JsonEditorProps } from "./JsonEditor";

vi.mock("./JsonEditor", () => ({
  JsonEditor: forwardRef<JsonEditorHandle, JsonEditorProps>(
    ({ ariaLabel, readOnly, value, onChange }, ref) => {
      useImperativeHandle(ref, () => ({ focus: vi.fn(), foldAll: vi.fn(), unfoldAll: vi.fn(), foldToLevel: vi.fn(), replace: vi.fn(), view: () => null }));
      return (
        <textarea
          aria-label={ariaLabel}
          readOnly={readOnly}
          value={value}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
            onChange?.(event.currentTarget.value)
          }
        />
      );
    },
  ),
}));

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function chooseMenuItem(name: string, pane = "Pane 1") {
  fireEvent.click(screen.getByRole("button", { name: `More ${pane} actions` }));
  fireEvent.click(screen.getByRole("menuitem", { name: new RegExp(`^${escapeRegExp(name)}`) }));
}

describe("JsonPane", () => {
  const writeText = vi.fn<(value: string) => Promise<void>>();

  beforeEach(() => {
    writeText.mockReset();
    writeText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
  });

  it("edits formatted text exactly and regenerates it after a view round trip", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <JsonPane document={createJsonDocument('{"ok":true}')} id="pane-1" onChange={onChange} />,
    );
    const editor = screen.getByLabelText("Pane 1 JSON editor");
    expect(editor).not.toHaveAttribute("readonly");

    fireEvent.change(editor, { target: { value: '{\n "ok": false\n}' } });
    const typed = onChange.mock.lastCall![0];
    expect(typed).toMatchObject({
      original: '{\n "ok": false\n}',
      formatted: '{\n "ok": false\n}',
      view: "formatted",
    });

    rerender(<JsonPane document={typed} id="pane-1" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Original" }));
    const original = onChange.mock.lastCall![0];
    rerender(<JsonPane document={original} id="pane-1" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Formatted" }));

    expect(onChange.mock.lastCall![0]).toMatchObject({
      original: '{\n "ok": false\n}',
      formatted: '{\n  "ok": false\n}',
      view: "formatted",
    });
  });

  it("prettifies edited original without replacing it", () => {
    const onChange = vi.fn();
    const document = editJsonDocument(createJsonDocument(), '{"ok":false}');
    render(<JsonPane document={document} id="pane-1" onChange={onChange} />);

    chooseMenuItem("Prettify in place");

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        original: '{"ok":false}',
        formatted: `{
  "ok": false
}`,
        view: "formatted",
      }),
    );
  });

  it("shows invalid JSON errors while preserving source", () => {
    render(
      <JsonPane
        document={createJsonDocument('{"broken": }')}
        id="pane-1"
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByText("Invalid JSON")).toBeInTheDocument();
    expect(screen.getByLabelText("Pane 1 JSON editor")).toHaveValue('{"broken": }');
  });

  it("copies the visible view and exposes an optional close action", async () => {
    const onClose = vi.fn();
    render(
      <JsonPane
        document={createJsonDocument('{"ok":true}')}
        id="pane-1"
        onChange={vi.fn()}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Copy pane" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`{
  "ok": true
}`));

    chooseMenuItem("Close pane");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("shows only matching parts read-only and restores the editor when find closes", () => {
    const onChange = vi.fn();
    render(
      <JsonPane
        document={createJsonDocument('{"user":{"name":"strings","age":3},"id":1}')}
        id="pane-1"
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Find in Pane 1" }));
    const input = screen.getByRole("textbox", { name: "Find" });
    fireEvent.change(input, { target: { value: "strings" } });
    expect(screen.getByText("1 / 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Only matching" }));
    const editor = screen.getByLabelText("Pane 1 JSON editor");
    // Variant B: the matching value's parent object keeps its other fields.
    expect(editor).toHaveValue('{\n  "user": {\n    "name": "strings",\n    "age": 3\n  }\n}');
    expect(editor).toHaveAttribute("readonly");
    fireEvent.click(screen.getByRole("button", { name: "Hide context fields" }));
    expect(editor).toHaveValue('{\n  "user": {\n    "name": "strings"\n  }\n}');

    fireEvent.change(input, { target: { value: "nope" } });
    expect(screen.getByText("No results")).toBeInTheDocument();
    expect(editor).not.toHaveAttribute("readonly");

    fireEvent.click(screen.getByRole("button", { name: "Close find" }));
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Pane 1 JSON editor")).not.toHaveAttribute("readonly");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("makes the title a drag handle only when the pane can be moved", () => {
    const onDragStart = vi.fn();
    const onDragEnd = vi.fn();
    const { rerender } = render(
      <JsonPane document={createJsonDocument()} id="pane-2" onChange={vi.fn()} />,
    );
    expect(screen.getByText("Pane 2")).not.toHaveAttribute("draggable");

    rerender(
      <JsonPane
        document={createJsonDocument()}
        id="pane-2"
        onChange={vi.fn()}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      />,
    );
    const handle = screen.getByTitle("Drag Pane 2 onto another pane to swap them");
    expect(handle).toHaveAttribute("draggable", "true");
    fireEvent.dragStart(handle);
    fireEvent.dragEnd(handle);
    expect(onDragStart).toHaveBeenCalled();
    expect(onDragEnd).toHaveBeenCalled();
  });

  it("explains that invalid JSON cannot be reduced to matching parts", () => {
    render(<JsonPane document={createJsonDocument("{bad")} id="pane-1" onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Find in Pane 1" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Find" }), { target: { value: "a" } });
    fireEvent.click(screen.getByRole("button", { name: "Only matching" }));
    expect(screen.getByText("Fix the JSON to show only matching parts.")).toBeInTheDocument();
  });

  it("searches again inside the filtered results and highlights only those", () => {
    render(
      <JsonPane
        document={createJsonDocument('{"a":{"name":"strings","tag":"x"},"b":{"name":"strings","tag":"y"}}')}
        id="pane-1"
        onChange={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Find in Pane 1" }));
    expect(screen.queryByRole("textbox", { name: "Find in results" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Find" }), { target: { value: "strings" } });
    fireEvent.click(screen.getByRole("button", { name: "Only matching" }));

    const inner = screen.getByRole("textbox", { name: "Find in results" });
    fireEvent.change(inner, { target: { value: "tag" } });
    const status = screen.getAllByRole("status").map((node) => node.textContent);
    expect(status).toContain("1 / 2");
    fireEvent.keyDown(inner, { key: "Enter" });
    expect(screen.getAllByRole("status").map((node) => node.textContent)).toContain("2 / 2");

    fireEvent.change(inner, { target: { value: "nope" } });
    expect(screen.getAllByText("No results").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Only matching" }));
    expect(screen.queryByRole("textbox", { name: "Find in results" })).not.toBeInTheDocument();
  });

  it("opens find with / when focus is in the pane but not in a field", () => {
    render(<JsonPane document={createJsonDocument('{"a":1}')} id="pane-1" onChange={vi.fn()} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Copy pane" }), { key: "/" });
    expect(screen.getByRole("search", { name: "Find in Pane 1" })).toBeInTheDocument();
  });
  it("offers one Fold to level entry with a level per nesting depth of the document", () => {
    render(<JsonPane document={createJsonDocument('{"a":[{"b":{"c":1}}],"d":{}}')} id="pane-1" onChange={vi.fn()} />);
    chooseMenuItem("Fold to level…");
    const levels = screen.getAllByRole("menuitem").filter((item) => item.closest(".overflow-menu__list--sub"));
    expect(levels).toHaveLength(3);
    expect(screen.getByRole("menuitem", { name: /^Level 3/ })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /^Level 4/ })).not.toBeInTheDocument();
  });
});
