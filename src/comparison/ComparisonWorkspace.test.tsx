import { forwardRef, StrictMode, useState, type ChangeEvent } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createComparisonState, editComparisonSide, type ComparisonState } from "./comparisonState";
import { ComparisonWorkspace } from "./ComparisonWorkspace";
import type { JsonEditorHandle, JsonEditorProps } from "../editor/JsonEditor";
import { useEditorZoom } from "../editor/useEditorZoom";
import { createWorkspaceState, type WorkspacePane } from "../workspace/paneState";

const editorChanges = new Map<string, (value: string) => void>();
vi.mock("../editor/JsonEditor", () => ({
  JsonEditor: forwardRef<JsonEditorHandle, JsonEditorProps>(({ ariaLabel, value, fontScale, diffMarks, onChange, onPaste, onZoomCommand }, _ref) => {
    editorChanges.set(ariaLabel!, (next) => onChange?.(next));
    const marks = diffMarks?.marks.map((mark) => `${mark.kind}${mark.selected ? "*" : ""}:${value.slice(mark.from, mark.to)}`);
    return <textarea aria-label={ariaLabel} value={value} data-font-scale={fontScale} data-marks={marks?.join(" | ")} data-focus-key={diffMarks?.focusKey}
      onChange={(event: ChangeEvent<HTMLTextAreaElement>) => onChange?.(event.currentTarget.value)}
      onPaste={(event) => { event.preventDefault(); onPaste?.(event.clipboardData.getData("text/plain")); }}
      onKeyDown={(event) => {
        if (!(event.ctrlKey || event.metaKey)) return;
        if (event.key === "=" || event.key === "+") onZoomCommand?.("increase");
        if (event.key === "0") onZoomCommand?.("reset");
      }} />;
  }),
}));

function Harness({ initial = createComparisonState(), onBack = vi.fn(), panes = [] }:
  { initial?: ComparisonState; onBack?: () => void; panes?: WorkspacePane[] }) {
  const [state, setState] = useState(initial);
  const { zoom, handleZoomCommand } = useEditorZoom();
  return <ComparisonWorkspace state={state} onChange={setState} panes={panes}
    zoom={zoom} onZoomCommand={handleZoomCommand} onBack={onBack} />;
}
const ready = (a: string, b: string) => editComparisonSide(createComparisonState(a), "b", b);
const summary = () => screen.getByRole("region", { name: "Differences" }).querySelector('[role="status"]')!;
const rowOf = (path: string) => screen.getByText(path).closest('[role="option"]')!;

describe("ComparisonWorkspace", () => {
  beforeEach(() => { localStorage.clear(); editorChanges.clear(); vi.restoreAllMocks(); });

  it("asks once before a loaded pane replaces a non-empty side", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const panes = createWorkspaceState('{"pane":1}').panes;
    render(<StrictMode><Harness initial={ready('{"a":1}', "")} panes={panes} /></StrictMode>);
    const loadA = () => fireEvent.change(screen.getByLabelText("Load Response A from pane"), { target: { value: "pane-1" } });

    loadA();
    expect(confirm).toHaveBeenCalledOnce();
    expect(confirm).toHaveBeenCalledWith("Replace Response A with Pane 1?");
    expect(screen.getByLabelText("Response A JSON editor")).toHaveValue('{"a":1}');

    confirm.mockReturnValue(true);
    loadA();
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("Response A JSON editor")).toHaveValue('{\n  "pane": 1\n}');
  });

  it("loads into an empty side without asking", () => {
    const confirm = vi.spyOn(window, "confirm");
    render(<Harness panes={createWorkspaceState('{"pane":1}').panes} />);
    fireEvent.change(screen.getByLabelText("Load Response B from pane"), { target: { value: "pane-1" } });
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Response B JSON editor")).toHaveValue('{\n  "pane": 1\n}');
  });

  it("keeps both sides when the editors change in the same update batch, then compares them", async () => {
    render(<Harness />);
    expect(summary()).toHaveTextContent("Paste JSON into both sides to compare");
    act(() => {
      editorChanges.get("Response A JSON editor")!('{"a":1}');
      editorChanges.get("Response B JSON editor")!('{"a":1}');
    });
    expect(screen.getByLabelText("Response A JSON editor")).toHaveValue('{"a":1}');
    await waitFor(() => expect(summary()).toHaveTextContent("No differences"));
  });

  it("has a single Compare button, the way back to the panes", () => {
    const onBack = vi.fn();
    render(<Harness onBack={onBack} />);
    expect(screen.getAllByRole("button", { name: /Compare/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Leave Compare" }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("announces equality for reordered keys and different whitespace", async () => {
    render(<Harness initial={ready('{"b":2,"a":1}', '{ "a": 1, "b": 2 }')} />);
    await waitFor(() => expect(summary()).toHaveTextContent("No differences"));
  });

  it("identifies the invalid side in its status bar", async () => {
    render(<Harness initial={ready('{"a":}', '{"a":1}')} />);
    await waitFor(() => expect(summary()).toHaveTextContent("Fix Response A to compare"));
    const sideA = screen.getByRole("region", { name: "Response A" });
    expect(sideA).toHaveTextContent("Invalid JSON");
    expect(screen.getByLabelText("Response B JSON editor")).toHaveValue('{"a":1}');
  });

  it("lists differences with kind, path and description; filters, steps and selects them", async () => {
    render(<Harness initial={ready('{"a":1,"b":"x","c":[1]}', '{"a":"1","b":"y"}')} />);
    await waitFor(() => expect(summary()).toHaveTextContent("Found 3 differences"));
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
    expect(rowOf("$.a")).toHaveAttribute("aria-selected", "true");
    expect(rowOf("$.a")).toHaveTextContent("Type$.anumber on the left, string on the right");
    expect(rowOf("$.b")).toHaveTextContent('Value$.b"x" → "y"');
    expect(rowOf("$.c")).toHaveTextContent('Missing$.cMissing property "c" from the object on the right side');
    expect(rowOf("$.c").querySelector("[data-mark]")).toHaveAttribute("data-mark", "removed");
    expect(screen.getByLabelText("Response A JSON editor").dataset.marks).toBe('type*:"a":1 | value:"b":"x" | removed:"c":[1]');
    expect(screen.getByLabelText("Response B JSON editor").dataset.marks).toBe('type*:"a":"1" | value:"b":"y"');

    fireEvent.click(screen.getByRole("button", { name: "Previous difference" }));
    expect(screen.getByText("3 of 3")).toBeInTheDocument();
    fireEvent.click(rowOf("$.b"));
    expect(screen.getByText("2 of 3")).toBeInTheDocument();
    expect(screen.getByLabelText("Response B JSON editor").dataset.marks).toBe('type:"a":"1" | value*:"b":"y"');
    fireEvent.keyDown(screen.getByRole("listbox", { name: "Differences" }), { key: "ArrowDown" });
    expect(rowOf("$.c")).toHaveAttribute("aria-selected", "true");

    expect(screen.getByRole("button", { name: "All 3" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Value 1" }));
    expect(screen.getByRole("button", { name: "Value 1" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("1 of 1")).toBeInTheDocument();
    expect(screen.queryByText("$.a")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Response A JSON editor").dataset.marks).toBe('value*:"b":"x"');
  });

  it("prettifies one pasted response", () => {
    render(<Harness initial={ready('{"b":1,"a":2}', '{"a":}')} />);
    fireEvent.click(screen.getByRole("button", { name: "Prettify Response A" }));
    expect(screen.getByLabelText("Response A JSON editor")).toHaveValue('{\n  "b": 1,\n  "a": 2\n}');
    fireEvent.click(screen.getByRole("button", { name: "Prettify Response B" }));
    expect(screen.getByLabelText("Response B JSON editor")).toHaveValue('{"a":}');
    expect(screen.getByRole("region", { name: "Response B" })).toHaveTextContent("Invalid JSON");
  });

  it("smart-formats, minifies and sorts one response, and folds from the header", () => {
    render(<Harness initial={ready('{"b":[1,2],"a":1}', '{"x":1}')} />);
    fireEvent.click(screen.getByRole("button", { name: "Smart format Response A" }));
    expect(screen.getByLabelText("Response A JSON editor")).toHaveValue('{\n  "b": [1, 2],\n  "a": 1\n}');
    fireEvent.click(screen.getByRole("button", { name: "Sort keys in Response A" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /A → Z/ }));
    expect(screen.getByLabelText("Response A JSON editor")).toHaveValue('{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ]\n}');
    fireEvent.click(screen.getByRole("button", { name: "Minify Response A" }));
    expect(screen.getByLabelText("Response A JSON editor")).toHaveValue('{"a":1,"b":[1,2]}');
    expect(screen.getAllByRole("button", { name: "Collapse all" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Expand all" })).toHaveLength(2);
  });

  it("prettifies a paste into either response, keeping number literals exact", () => {
    render(<Harness />);
    const paste = (label: string, text: string) =>
      fireEvent.paste(screen.getByLabelText(label), { clipboardData: { getData: () => text } });
    paste("Response A JSON editor", '{"id":12345678901234567890,"ok":true}');
    expect(screen.getByLabelText("Response A JSON editor")).toHaveValue('{\n  "id": 12345678901234567890,\n  "ok": true\n}');
    paste("Response B JSON editor", '{"id":');
    expect(screen.getByLabelText("Response B JSON editor")).toHaveValue('{"id":');
  });

  it("resizes Response A and B with the workspace divider and remembers only the split", () => {
    const { unmount } = render(<Harness initial={ready('{"secret":1}', "")} />);
    const divider = screen.getByRole("separator", { name: "Resize Response A and Response B" });
    expect(divider).toHaveAttribute("aria-valuenow", "50");
    fireEvent.keyDown(divider, { key: "ArrowRight" });
    expect(divider).toHaveAttribute("aria-valuenow", "52");
    const stored = localStorage.getItem("zen-json-formatter.compareSplit")!;
    expect(JSON.parse(stored)).toMatchObject({ sideBySide: 0.52, stacked: 0.5 });
    expect(stored).not.toContain("secret");
    unmount();

    render(<Harness />);
    const again = screen.getByRole("separator", { name: "Resize Response A and Response B" });
    expect(again).toHaveAttribute("aria-valuenow", "52");
    fireEvent.doubleClick(again);
    expect(again).toHaveAttribute("aria-valuenow", "50");
  });

  it("scrolls only the side that has the selected difference; the other follows by synchronised scrolling", async () => {
    render(<Harness initial={ready('{"a":1,"c":[1]}', '{"a":2,"d":true}')} />);
    await waitFor(() => expect(summary()).toHaveTextContent("Found 3 differences"));
    const [a, b] = ["Response A JSON editor", "Response B JSON editor"].map((label) => screen.getByLabelText(label));
    expect(a.dataset.focusKey).toBeDefined();
    expect(b.dataset.focusKey).toBeUndefined();
    fireEvent.click(rowOf("$.d"));
    expect(b.dataset.focusKey).toBeDefined();
    expect(a.dataset.focusKey).toBeUndefined();
  });

  it("resizes the editors against the differences list with the same kind of divider", () => {
    const { unmount } = render(<Harness initial={ready('{"secret":1}', "")} />);
    const divider = screen.getByRole("separator", { name: "Resize the editors and the differences list" });
    expect(divider).toHaveAttribute("aria-orientation", "horizontal");
    expect(divider).toHaveAttribute("aria-valuenow", "57");
    fireEvent.keyDown(divider, { key: "ArrowUp" });
    expect(divider).toHaveAttribute("aria-valuenow", "55");
    const stored = localStorage.getItem("zen-json-formatter.compareSplit")!;
    expect(JSON.parse(stored).editors).toBeCloseTo(0.551);
    expect(stored).not.toContain("secret");
    unmount();

    render(<Harness />);
    const again = screen.getByRole("separator", { name: "Resize the editors and the differences list" });
    expect(again).toHaveAttribute("aria-valuenow", "55");
    fireEvent.doubleClick(again);
    expect(again).toHaveAttribute("aria-valuenow", "57");
  });

  it("swaps and clears sides", () => {
    render(<Harness initial={ready("A", "B")} />);
    fireEvent.click(screen.getByRole("button", { name: "Swap sides" }));
    expect(screen.getByLabelText("Response A JSON editor")).toHaveValue("B");
    fireEvent.click(screen.getByRole("button", { name: "Clear Response A" }));
    expect(screen.getByLabelText("Response A JSON editor")).toHaveValue("");
  });

  it("shares one zoom level across both response editors", () => {
    render(<Harness />);
    const a = screen.getByLabelText("Response A JSON editor");
    const b = screen.getByLabelText("Response B JSON editor");
    fireEvent.keyDown(a, { key: "=", ctrlKey: true });
    expect(a).toHaveAttribute("data-font-scale", "110");
    expect(b).toHaveAttribute("data-font-scale", "110");
    fireEvent.keyDown(b, { key: "0", ctrlKey: true });
    expect(a).toHaveAttribute("data-font-scale", "100");
  });
});
