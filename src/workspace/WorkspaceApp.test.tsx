import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { REMEMBER_PASTES_STORAGE_KEY } from "../history/rememberPastes";
import { memoryHistoryStore } from "../test/memoryHistoryStore";
import { WorkspaceApp } from "./WorkspaceApp";

vi.mock("../editor/JsonPane", () => ({
  JsonPane: ({ document, id, fontScale, onClose, onDragStart, onDragEnd }: {
    document: { original: string }; id: string; fontScale?: number; onClose?: () => void;
    onDragStart?: (event: unknown) => void; onDragEnd?: () => void;
  }) => <section aria-label={id}>
    <span>{document.original || "Empty pane"}</span>
    <span data-testid={`font-scale-${id}`}>{fontScale}</span>
    <button type="button" onClick={onClose}>Close {id}</button>
    {onDragStart ? <span draggable onDragStart={onDragStart} onDragEnd={onDragEnd}>Move {id}</span> : null}
  </section>,
}));

vi.mock("../comparison/ComparisonWorkspace", () => ({
  ComparisonWorkspace: ({ state, onBack }: {
    state: { a: string; b: string }; onBack: () => void;
  }) => <section aria-label="JSON comparison workspace">
    <textarea aria-label="Response A JSON editor" readOnly value={state.a} />
    <textarea aria-label="Response B JSON editor" readOnly value={state.b} />
    <button type="button" onClick={onBack}>Back to workspace</button>
  </section>,
}));

function openMenu() {
  fireEvent.click(screen.getByRole("button", { name: "More workspace actions" }));
}

describe("WorkspaceApp", () => {
  beforeEach(() => localStorage.clear());

  it("shares one zoom level across panes from the workspace header", () => {
    localStorage.setItem("zen-json-formatter.editorZoom", "100");
    render(<WorkspaceApp initialLaunch={{ mode: "panes", source: '{"a":1}' }} />);
    expect(screen.getByTestId("font-scale-pane-1")).toHaveTextContent("100");
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /^Zoom in/ }));
    expect(screen.getByTestId("font-scale-pane-1")).toHaveTextContent("110");
  });

  it("starts panes from a panes launch and adds up to four", () => {
    render(<WorkspaceApp initialLaunch={{ mode: "panes", source: '{"from":"popup"}' }} />);
    expect(screen.getByText('{"from":"popup"}')).toBeInTheDocument();
    const add = screen.getByRole("button", { name: "Add pane" });
    fireEvent.click(add); fireEvent.click(add); fireEvent.click(add);
    expect(screen.getAllByLabelText(/pane-/)).toHaveLength(4);
    expect(add).toBeDisabled();
  });

  it("offers layouts for the pane count from the Layout menu and switches between them", () => {
    render(<WorkspaceApp />);
    const layout = screen.getByRole("button", { name: "Layout" });
    expect(layout).toBeDisabled();

    const add = screen.getByRole("button", { name: "Add pane" });
    fireEvent.click(add); fireEvent.click(add);
    const dividers = () => screen.getAllByRole("separator").filter((item) => item.hasAttribute("aria-valuenow"));
    expect(dividers()).toHaveLength(2);
    fireEvent.click(layout);
    expect(screen.getByRole("menuitemradio", { name: "Main and stacked" })).toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getByRole("menuitemradio", { name: "Three columns" }));
    expect(dividers().map((divider) => divider.getAttribute("aria-label")))
      .toEqual(["Resize columns 1 and 2", "Resize columns 2 and 3"]);
    fireEvent.click(layout);
    expect(screen.getByRole("menuitemradio", { name: "Three columns" })).toHaveAttribute("aria-checked", "true");
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });

    fireEvent.click(add);
    fireEvent.click(layout);
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Four columns" }));
    expect(dividers()).toHaveLength(3);
  });

  it("remembers resized layouts across workspaces", () => {
    const { unmount } = render(<WorkspaceApp />);
    fireEvent.click(screen.getByRole("button", { name: "Add pane" }));
    fireEvent.keyDown(screen.getByRole("separator"), { key: "ArrowRight" });
    unmount();

    render(<WorkspaceApp />);
    fireEvent.click(screen.getByRole("button", { name: "Add pane" }));
    expect(screen.getByRole("separator")).toHaveAttribute("aria-valuenow", "52");
  });

  it("resizes panes from the keyboard", () => {
    render(<WorkspaceApp />);
    fireEvent.click(screen.getByRole("button", { name: "Add pane" }));
    const divider = screen.getByRole("separator", { name: "Resize columns 1 and 2" });
    expect(divider).toHaveAttribute("aria-valuenow", "50");

    fireEvent.keyDown(divider, { key: "ArrowRight" });
    expect(divider).toHaveAttribute("aria-valuenow", "52");
    fireEvent.keyDown(divider, { key: "ArrowUp" });
    expect(divider).toHaveAttribute("aria-valuenow", "52");
    fireEvent.doubleClick(divider);
    expect(divider).toHaveAttribute("aria-valuenow", "50");
  });

  it("swaps panes by dragging one onto another", () => {
    render(<WorkspaceApp initialLaunch={{ mode: "panes", source: '{"first":1}' }} />);
    fireEvent.click(screen.getByRole("button", { name: "Add pane" }));
    const left = (id: string) => screen.getByLabelText(id).parentElement!.style.left;
    expect([left("pane-1"), left("pane-2")]).toEqual(["calc(0% + 0px)", "calc(50% + 3px)"]);

    const dataTransfer = { setData: vi.fn(), effectAllowed: "", dropEffect: "" };
    fireEvent.dragStart(screen.getByText("Move pane-2"), { dataTransfer });
    fireEvent.dragOver(screen.getByLabelText("pane-1"), { dataTransfer });
    fireEvent.drop(screen.getByLabelText("pane-1"), { dataTransfer });

    expect(dataTransfer.setData).toHaveBeenCalledWith("application/x-zen-json-pane", "pane-2");
    expect([left("pane-1"), left("pane-2")]).toEqual(["calc(50% + 3px)", "calc(0% + 0px)"]);
    expect(screen.getByText('{"first":1}')).toBeInTheDocument();
  });

  it("closes the final pane into one empty pane", () => {
    render(<WorkspaceApp initialLaunch={{ mode: "panes", source: '{"kept":true}' }} />);
    fireEvent.click(screen.getByRole("button", { name: "Close pane-1" }));
    expect(screen.getByText("Empty pane")).toBeInTheDocument();
  });

  it("opens a comparison launch with Response A and an empty Response B", () => {
    render(<WorkspaceApp initialLaunch={{ mode: "comparison", responseA: '{"from":"popup"}' }} />);
    expect(screen.getByLabelText("Response A JSON editor")).toHaveValue('{"from":"popup"}');
    expect(screen.getByLabelText("Response B JSON editor")).toHaveValue("");
  });

  it("preserves pane documents while entering and leaving comparison", () => {
    render(<WorkspaceApp initialLaunch={{ mode: "panes", source: '{"kept":true}' }} />);
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    expect(screen.getByLabelText("JSON comparison workspace")).toBeInTheDocument();
    // The header says where you are and leads back; pane actions are gone.
    const mode = screen.getByRole("navigation", { name: "Workspace mode" });
    expect(mode).toHaveTextContent("PanesCompare");
    expect(screen.queryByRole("button", { name: "Add pane" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Compare" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to workspace" }));
    expect(screen.getByText('{"kept":true}')).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    fireEvent.click(screen.getByRole("button", { name: "Panes" }));
    expect(screen.getByText('{"kept":true}')).toBeInTheDocument();
  });

  it("keeps only the ⋯ menu after Add pane: no keyboard or theme icons in the header", () => {
    render(<WorkspaceApp />);
    expect(screen.queryByRole("button", { name: /Keyboard shortcuts|Switch to (dark|light) theme/ })).not.toBeInTheDocument();
    openMenu();
    expect(screen.getByRole("menuitem", { name: /^Keyboard shortcuts/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: /^Switch to (dark|light) theme/ }));
    expect(document.documentElement.dataset.theme).toMatch(/dark|light/);
    openMenu();
    expect(screen.queryByRole("menuitem", { name: /^Paste history/ })).not.toBeInTheDocument();
  });

  it("opens a saved paste from the history panel in the empty pane, then in a new pane", async () => {
    localStorage.setItem(REMEMBER_PASTES_STORAGE_KEY, "true");
    const store = memoryHistoryStore([
      { id: "x", text: '{"saved":1}', savedAt: Date.now() - 60_000 },
    ]);
    render(<WorkspaceApp historyStore={store} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /^Paste history/ }));
    const row = await screen.findByRole("button", { name: /\{"saved":1\}/ });
    fireEvent.click(row);
    expect(screen.queryByRole("dialog", { name: "Paste history" })).not.toBeInTheDocument();
    expect(screen.getAllByLabelText(/pane-/)).toHaveLength(1);
    expect(screen.getByText('{"saved":1}')).toBeInTheDocument();

    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /^Paste history/ }));
    fireEvent.click(await screen.findByRole("button", { name: /\{"saved":1\}/ }));
    expect(screen.getAllByLabelText(/pane-/)).toHaveLength(2);
  });
});

describe("compact view", () => {
  it("is toggled from the menu: no gap between panes, remembered, and Alt+Shift+Z toggles it too", () => {
    localStorage.clear();
    const { container } = render(<WorkspaceApp initialLaunch={{ mode: "panes", source: "{}" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Add pane" }));
    const slot = (id: string) => container.querySelector<HTMLElement>(`[data-pane-id="${id}"]`)!;
    expect(slot("pane-2").style.left).toBe("calc(50% + 3px)");

    fireEvent.click(screen.getByRole("button", { name: "More workspace actions" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /^Compact view/ }));
    expect(container.querySelector(".workspace-shell")).toHaveAttribute("data-compact", "true");
    expect(slot("pane-2").style.left).toBe("calc(50% + 0px)");
    expect(localStorage.getItem("zen-json-formatter.compactView")).toBe("1");

    fireEvent.keyDown(window, { code: "KeyZ", altKey: true, shiftKey: true });
    expect(container.querySelector(".workspace-shell")).not.toHaveAttribute("data-compact");
    expect(localStorage.getItem("zen-json-formatter.compactView")).toBe("0");
    localStorage.clear();
  });
});
