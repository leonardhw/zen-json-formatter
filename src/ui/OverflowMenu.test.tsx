import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OverflowMenu, type MenuEntry } from "./OverflowMenu";

function setup() {
  const fold = vi.fn();
  const zoomIn = vi.fn();
  const items: MenuEntry[] = [
    { label: "Zoom in", icon: "plus", onSelect: zoomIn },
    { label: "Zoom out", icon: "minus", onSelect: vi.fn() },
    "divider",
    {
      label: "Fold to level…",
      icon: "chevronRight",
      submenu: [1, 2, 3].map((level) => ({ label: `Level ${level}`, onSelect: () => fold(level) })),
    },
  ];
  render(<OverflowMenu label="More actions" items={items} />);
  fireEvent.click(screen.getByRole("button", { name: "More actions" }));
  return { fold, zoomIn };
}

describe("OverflowMenu", () => {
  it("gives every item an icon slot so labels line up", () => {
    setup();
    const items = screen.getAllByRole("menuitem");
    for (const item of items) expect(item.querySelector(".overflow-menu__icon")).not.toBeNull();
    expect(items[1].querySelector(".overflow-menu__icon svg")).not.toBeNull();
  });

  it("opens a submenu from the keyboard and returns to its trigger", () => {
    const { fold } = setup();
    const trigger = screen.getByRole("menuitem", { name: /Fold to level/ });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    trigger.focus();
    fireEvent.keyDown(trigger, { key: "ArrowRight" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const submenu = screen.getByRole("menu", { name: "Fold to level…" });
    expect(screen.getByRole("menuitem", { name: "Level 1" })).toHaveFocus();

    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(screen.getByRole("menuitem", { name: "Level 2" })).toHaveFocus();

    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    expect(submenu).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: "Level 3" }));
    expect(fold).toHaveBeenCalledWith(3);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("moves only through the open menu's own items and closes on Escape", () => {
    const { zoomIn } = setup();
    expect(screen.getByRole("menuitem", { name: "Zoom in" })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    expect(screen.getByRole("menuitem", { name: /Fold to level/ })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "More actions" })).toHaveFocus();
    expect(zoomIn).not.toHaveBeenCalled();
  });
});
