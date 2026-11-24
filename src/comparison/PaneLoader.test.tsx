import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createJsonDocument, setJsonDocumentView } from "../json/documentState";
import { PaneLoader } from "./PaneLoader";

describe("PaneLoader", () => {
  it("loads the currently visible representation", () => {
    const onLoad = vi.fn();
    const formatted = createJsonDocument('{"formatted":true}');
    const original = setJsonDocumentView(createJsonDocument('{"original":true}'), "original");
    render(<PaneLoader side="a" panes={[
      { id: "pane-1", document: formatted }, { id: "pane-2", document: original },
    ]} onLoad={onLoad} />);
    fireEvent.change(screen.getByLabelText("Load Response A from pane"), { target: { value: "pane-1" } });
    expect(onLoad).toHaveBeenLastCalledWith('{\n  "formatted": true\n}', "Pane 1");
    fireEvent.change(screen.getByLabelText("Load Response A from pane"), { target: { value: "pane-2" } });
    expect(onLoad).toHaveBeenLastCalledWith('{"original":true}', "Pane 2");
  });

  it("only offers panes that contain JSON", () => {
    render(<PaneLoader side="a" panes={[
      { id: "pane-1", document: createJsonDocument("") },
      { id: "pane-2", document: createJsonDocument('{"a":1}') },
      { id: "pane-3", document: createJsonDocument("  \n") },
    ]} onLoad={vi.fn()} />);
    expect(screen.getAllByRole("option").map((option) => option.textContent))
      .toEqual(["Load from pane…", "Pane 2"]);
  });

  it("stays out of the way when no pane has JSON to load", () => {
    render(<PaneLoader side="a" panes={[{ id: "pane-1", document: createJsonDocument("") }]} onLoad={vi.fn()} />);
    expect(screen.queryByLabelText("Load Response A from pane")).not.toBeInTheDocument();
  });
});
