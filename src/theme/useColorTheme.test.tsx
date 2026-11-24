import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { COLOR_THEME_STORAGE_KEY } from "./colorTheme";
import { applyStoredColorTheme, themeMenuItem, useColorTheme } from "./useColorTheme";

describe("color theme menu item", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it("leaves the system theme in charge until chosen", () => {
    applyStoredColorTheme();
    const { result } = renderHook(() => themeMenuItem(useColorTheme()));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(result.current).toMatchObject({ label: "Switch to dark theme", icon: "moon" });
  });

  it("switches the page theme and remembers the choice", () => {
    const { result } = renderHook(() => themeMenuItem(useColorTheme()));
    act(() => result.current.onSelect!());
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(COLOR_THEME_STORAGE_KEY)).toBe("dark");
    expect(result.current).toMatchObject({ label: "Switch to light theme", icon: "sun" });

    act(() => result.current.onSelect!());
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("restores a stored choice onto the page", () => {
    localStorage.setItem(COLOR_THEME_STORAGE_KEY, "dark");
    applyStoredColorTheme();
    const { result } = renderHook(() => themeMenuItem(useColorTheme()));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(result.current.label).toBe("Switch to light theme");
  });
});
