import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ShortcutsSheet } from "./ShortcutsSheet";

describe("ShortcutsSheet", () => {
  it("groups the shortcuts that work in the app, one key cap per key", () => {
    render(<ShortcutsSheet onClose={vi.fn()} />);
    const sheet = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
    expect(within(sheet).getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent))
      .toEqual(["Find", "Folding", "Editor", "General"]);

    const foldAll = within(sheet).getByText("Fold all").closest(".sheet__row")!;
    expect([...foldAll.querySelectorAll("kbd")].map((key) => key.textContent)).toEqual(["Ctrl+K", "Ctrl+0"]);
    const next = within(sheet).getByText("Next match").closest(".sheet__row")!;
    expect([...next.querySelectorAll("kbd")].map((key) => key.textContent)).toEqual(["Enter", "↓"]);
    expect(next).toHaveTextContent("Enter/↓");
  });

  it("does not advertise shortcuts the browser keeps for itself", () => {
    render(<ShortcutsSheet onClose={vi.fn()} />);
    const keys = screen.getAllByRole("dialog")[0].querySelectorAll("kbd");
    for (const key of keys) expect(key.textContent).not.toMatch(/^(Ctrl\+(W|H|Shift\+N|Shift\+P|[1-9]))$/);
  });

  it("closes on Escape and from the close button", () => {
    const onClose = vi.fn();
    render(<ShortcutsSheet onClose={onClose} />);
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
