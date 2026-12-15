import { forwardRef, useImperativeHandle, type ChangeEvent } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createJsonDocument, getJsonDocumentText } from "../json/documentState";
import { JsonPane } from "./JsonPane";
import type { JsonEditorHandle, JsonEditorProps } from "./JsonEditor";

const handle = vi.hoisted(() => ({
  foldAll: vi.fn(), unfoldAll: vi.fn(), replace: vi.fn(),
}));

vi.mock("./JsonEditor", () => ({
  JsonEditor: forwardRef<JsonEditorHandle, JsonEditorProps>(({ ariaLabel, value, onChange }, ref) => {
    useImperativeHandle(ref, () => ({
      focus: vi.fn(), foldAll: handle.foldAll, unfoldAll: handle.unfoldAll, foldToLevel: vi.fn(),
      replace: handle.replace, view: () => null,
    }));
    return (
      <textarea aria-label={ariaLabel} value={value}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>) => onChange?.(event.currentTarget.value)} />
    );
  }),
}));

const openFind = () => fireEvent.click(screen.getByRole("button", { name: "Find in Pane 1" }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("JsonPane edit tools", () => {
  beforeEach(() => {
    handle.foldAll.mockClear();
    handle.unfoldAll.mockClear();
    handle.replace.mockClear();
  });

  it("expands and collapses everything from the toolbar", () => {
    render(<JsonPane document={createJsonDocument('{"a":{"b":1}}')} id="pane-1" onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(handle.foldAll).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
    expect(handle.unfoldAll).toHaveBeenCalledTimes(1);
  });

  it("sorts keys A to Z and Z to A through the document", () => {
    const onChange = vi.fn();
    render(<JsonPane document={createJsonDocument('{"b":1,"a":2}')} id="pane-1" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Sort keys in Pane 1" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /A → Z/ }));
    expect(getJsonDocumentText(onChange.mock.lastCall![0])).toBe('{\n  "a": 2,\n  "b": 1\n}');
    fireEvent.click(screen.getByRole("button", { name: "Sort keys in Pane 1" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Z → A/ }));
    expect(getJsonDocumentText(onChange.mock.lastCall![0])).toBe('{\n  "b": 1,\n  "a": 2\n}');
  });

  it("disables the edit tools for an empty pane", () => {
    render(<JsonPane document={createJsonDocument("")} id="pane-1" onChange={vi.fn()} />);
    for (const name of ["Expand all", "Collapse all", "Sort keys in Pane 1"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
  });

  it("offers a Smart view next to Formatted", () => {
    const onChange = vi.fn();
    render(<JsonPane document={createJsonDocument('{"a":1,"b":[2,3]}')} id="pane-1" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Smart" }));
    expect(onChange.mock.lastCall![0]).toMatchObject({ view: "smart" });
    expect(getJsonDocumentText(onChange.mock.lastCall![0])).toBe('{\n  "a": 1,\n  "b": [2, 3]\n}');
  });

  it("hides the status bar in compact view and keeps it otherwise", () => {
    const { rerender } = render(<JsonPane document={createJsonDocument('{"a":1}')} id="pane-1" onChange={vi.fn()} />);
    expect(screen.getByText("Valid JSON")).toBeInTheDocument();
    rerender(<JsonPane document={createJsonDocument('{"a":1}')} id="pane-1" compact onChange={vi.fn()} />);
    expect(screen.queryByText("Valid JSON")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Pane 1" })).toHaveAttribute("data-compact", "true");
  });
});

describe("find and replace", () => {
  beforeEach(() => handle.replace.mockClear());

  it("replaces the current match, then all matches, with JSON-safe text", () => {
    render(<JsonPane document={createJsonDocument('{"a":"cat","b":"cat"}')} id="pane-1" onChange={vi.fn()} />);
    openFind();
    type("Find", "cat");
    expect(screen.queryByLabelText("Replace with")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Toggle replace" }));
    type("Replace with", "dog");

    const row = screen.getByRole("group", { name: "Replace" });
    fireEvent.click(within(row).getByRole("button", { name: "Replace" }));
    const [first] = handle.replace.mock.lastCall![0];
    expect(first).toMatchObject({ insert: "dog" });
    expect(handle.replace.mock.lastCall![0]).toHaveLength(1);

    fireEvent.click(within(row).getByRole("button", { name: "All" }));
    expect(handle.replace.mock.lastCall![0]).toHaveLength(2);
  });

  it("does nothing without matches and explains why while showing only matches", () => {
    render(<JsonPane document={createJsonDocument('{"a":"cat"}')} id="pane-1" onChange={vi.fn()} />);
    openFind();
    fireEvent.click(screen.getByRole("button", { name: "Toggle replace" }));
    type("Find", "zzz");
    const row = screen.getByRole("group", { name: "Replace" });
    expect(within(row).getByRole("button", { name: "Replace" })).toBeDisabled();
    expect(within(row).getByRole("button", { name: "All" })).toBeDisabled();

    type("Find", "cat");
    fireEvent.click(screen.getByRole("button", { name: "Only matching" }));
    expect(screen.queryByRole("group", { name: "Replace" })).not.toBeInTheDocument();
    expect(screen.getByText(/Show all to replace/)).toBeInTheDocument();
  });
});
