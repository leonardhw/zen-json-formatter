import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HistoryPanel, type HistoryPanelProps } from "./HistoryPanel";

const now = 60 * 60_000;
const entries = [
  { id: "b", text: '{"b":2}', savedAt: now - 3 * 60_000 },
  { id: "a", text: "{a:1}", savedAt: now - 30_000 },
];

function renderPanel(overrides: Partial<HistoryPanelProps> = {}) {
  const props: HistoryPanelProps = {
    remember: true,
    entries,
    unavailable: false,
    now,
    onRememberChange: vi.fn(),
    onSelect: vi.fn(),
    onRemove: vi.fn(),
    onClearAll: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  render(<HistoryPanel {...props} />);
  return props;
}

describe("HistoryPanel", () => {
  it("lists entries with excerpt, size and age, and flags invalid JSON", () => {
    renderPanel();

    const row = screen.getByRole("button", { name: /\{"b":2\}/ });
    expect(row).toHaveTextContent('{"b":2}7 B3 min ago');
    expect(screen.getAllByRole("img", { name: "Invalid JSON" })).toHaveLength(1);
    // Every row reserves the same icon slot, so the excerpts line up.
    const slots = screen.getAllByRole("listitem").map((item) => item.querySelector(".history-list__mark"));
    expect(slots.every((slot) => slot !== null)).toBe(true);
    expect(slots.map((slot) => slot!.querySelector("svg") !== null)).toEqual([false, true]);
    expect(screen.getByText("Saved only on this device (IndexedDB), last 10 pastes. Turn off to delete them all."))
      .toBeInTheDocument();
  });

  it("selects and deletes single entries", () => {
    const props = renderPanel();

    fireEvent.click(screen.getByRole("button", { name: /\{"b":2\}/ }));
    fireEvent.click(screen.getAllByRole("button", { name: "Delete saved paste" })[1]);

    expect(props.onSelect).toHaveBeenCalledWith("b");
    expect(props.onRemove).toHaveBeenCalledWith("a");
  });

  it("asks inside the panel before unticking deletes history", () => {
    const props = renderPanel();
    const toggle = screen.getByRole("switch", { name: "Remember pastes" });
    expect(toggle).toHaveAttribute("aria-checked", "true");

    fireEvent.click(toggle);
    const confirm = screen.getByRole("alertdialog", { name: "Turn off Remember pastes?" });
    expect(confirm).toHaveTextContent("This deletes 2 saved pastes from this device.");
    expect(screen.getByRole("button", { name: "Keep history" })).toHaveFocus();
    expect(props.onRememberChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Keep history" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(props.onRememberChange).not.toHaveBeenCalled();

    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: "Delete and turn off" }));
    expect(props.onRememberChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks inside the panel before deleting all history", () => {
    const props = renderPanel({ entries: [entries[0]] });

    fireEvent.click(screen.getByRole("button", { name: "Clear history" }));
    expect(screen.getByRole("alertdialog", { name: "Delete all history?" }))
      .toHaveTextContent("This deletes 1 saved paste from this device.");
    expect(props.onClearAll).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(props.onClearAll).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Clear history" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete all" }));
    expect(props.onClearAll).toHaveBeenCalled();
  });

  it("unticks immediately when there is nothing to delete", () => {
    const props = renderPanel({ entries: [] });

    fireEvent.click(screen.getByRole("switch", { name: "Remember pastes" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(props.onRememberChange).toHaveBeenCalledWith(false);
  });

  it("shows only the switch and an explanation while remembering is off", () => {
    const props = renderPanel({ remember: false, entries: [] });

    expect(screen.getByText(/Turn on Remember pastes to keep your last 10 pastes on this device/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear history" })).not.toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Remember pastes" })).toHaveAttribute("aria-checked", "false");
    fireEvent.click(screen.getByRole("switch", { name: "Remember pastes" }));
    expect(props.onRememberChange).toHaveBeenCalledWith(true);
  });

  it("reports an unavailable store and closes on Escape or the close button", () => {
    const props = renderPanel({ unavailable: true });

    expect(screen.getByRole("alert")).toHaveTextContent("History unavailable");
    fireEvent.keyDown(screen.getByRole("dialog", { name: "Paste history" }), { key: "Escape" });
    expect(props.onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Close paste history" }));
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });
});
