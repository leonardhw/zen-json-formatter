import { describe, expect, it } from "vitest";
import {
  addPane,
  closePane,
  createWorkspaceState,
  movePane,
  openInPane,
  resetPaneDivider,
  resizePaneLayout,
  selectPaneLayout,
  updatePane,
} from "./paneState";

describe("workspace pane state", () => {
  it("starts with one pane containing transferred JSON", () => {
    const state = createWorkspaceState('{"from":"popup"}');

    expect(state.panes).toHaveLength(1);
    expect(state.panes[0].document.original).toBe('{"from":"popup"}');
    expect(state.layout.preset).toBe("single");
  });

  it("adds panes explicitly up to four and picks the default layout for each count", () => {
    let state = createWorkspaceState();
    state = addPane(state);
    expect(state.layout.preset).toBe("columns-2");

    state = addPane(state);
    expect(state.layout.preset).toBe("main-stack");

    state = addPane(state);
    expect(state.panes).toHaveLength(4);
    expect(state.layout.preset).toBe("grid");
    expect(addPane(state)).toBe(state);
  });

  it("updates and closes panes while always keeping one workspace pane", () => {
    let state = addPane(createWorkspaceState('{"one":1}'));
    state = updatePane(state, "pane-2", '{"two":2}');
    expect(state.panes[1].document.original).toBe('{"two":2}');

    state = closePane(state, "pane-1");
    expect(state.panes.map((pane) => pane.id)).toEqual(["pane-2"]);
    expect(state.layout.preset).toBe("single");

    state = closePane(state, "pane-2");
    expect(state.panes).toHaveLength(1);
    expect(state.panes[0].document.original).toBe("");
  });

  it("selects only layouts that fit the current pane count", () => {
    const state = addPane(addPane(createWorkspaceState()));

    expect(selectPaneLayout(state, "columns-3").layout.preset).toBe("columns-3");
    expect(selectPaneLayout(state, "grid")).toBe(state);
  });

  it("brings back remembered sizes and resets them when the current layout is picked again", () => {
    let state = resizePaneLayout(addPane(createWorkspaceState()), { kind: "column", index: 0 }, 0.7);
    state = selectPaneLayout(state, "main-side");
    state = selectPaneLayout(state, "columns-2");
    expect(state.layout.columns[0]).toBeCloseTo(0.7);

    state = selectPaneLayout(state, "columns-2");
    expect(state.layout.columns).toEqual([0.5, 0.5]);
  });

  it("starts from remembered layouts and recalls them as panes come and go", () => {
    const remembered = resizePaneLayout(
      selectPaneLayout(addPane(addPane(createWorkspaceState())), "columns-3"),
      { kind: "column", index: 0 }, 0.2,
    ).layoutMemory;

    let state = addPane(addPane(createWorkspaceState("", remembered)));
    expect(state.layout.preset).toBe("columns-3");
    expect(state.layout.columns[0]).toBeCloseTo(0.2);

    state = closePane(addPane(state), "pane-4");
    expect(state.layout.preset).toBe("columns-3");
  });

  it("resizes the current layout", () => {
    const state = resizePaneLayout(addPane(createWorkspaceState()), { kind: "column", index: 0 }, 0.7);

    expect(state.layout.columns[0]).toBeCloseTo(0.7);
    expect(state.layout.columns[1]).toBeCloseTo(0.3);
  });

  it("resets a resized divider and remembers the reset sizes", () => {
    const resized = resizePaneLayout(addPane(createWorkspaceState()), { kind: "column", index: 0 }, 0.7);
    const reset = resetPaneDivider(resized, { kind: "column", index: 0 });
    expect(reset.layout.columns).toEqual([0.5, 0.5]);
    expect(reset.layoutMemory.sizes["columns-2"]?.columns).toEqual([0.5, 0.5]);
  });

  it("swaps two panes' places and ignores unknown or identical panes", () => {
    const state = addPane(addPane(createWorkspaceState()));

    expect(movePane(state, "pane-3", "pane-1").panes.map((pane) => pane.id))
      .toEqual(["pane-3", "pane-2", "pane-1"]);
    expect(movePane(state, "pane-2", "pane-2")).toBe(state);
    expect(movePane(state, "pane-9", "pane-1")).toBe(state);
  });

  it("opens a document in the focused empty pane, another empty pane, a new pane, or the focused pane", () => {
    let state = createWorkspaceState();
    state = openInPane(state, '{"a":1}', "pane-1");
    expect(state.panes.map((pane) => pane.document.original)).toEqual(['{"a":1}']);
    expect(state.panes[0].document.view).toBe("formatted");

    state = openInPane(state, '{"b":2}', "pane-1");
    expect(state.panes.map((pane) => pane.id)).toEqual(["pane-1", "pane-2"]);
    expect(state.panes[1].document.original).toBe('{"b":2}');

    state = addPane(addPane(state));
    state = openInPane(state, '{"c":3}', "pane-1");
    expect(state.panes.map((pane) => pane.document.original)).toEqual(['{"a":1}', '{"b":2}', '{"c":3}', ""]);

    state = openInPane(state, '{"d":4}', "pane-4");
    expect(state.panes[3].document.original).toBe('{"d":4}');

    state = openInPane(state, '{"e":5}', "pane-2");
    expect(state.panes).toHaveLength(4);
    expect(state.panes[1].document.original).toBe('{"e":5}');
  });
});
