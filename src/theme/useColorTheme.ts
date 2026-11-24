import { useSyncExternalStore } from "react";
import type { MenuItem } from "../ui/OverflowMenu";
import {
  readColorTheme,
  resolveColorTheme,
  toggleColorTheme,
  writeColorTheme,
  type ColorTheme,
} from "./colorTheme";

const listeners = new Set<() => void>();
const systemDark = () => window.matchMedia?.("(prefers-color-scheme: dark)");

function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = systemDark();
  media?.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    media?.removeEventListener("change", listener);
  };
}

function getSnapshot(): ColorTheme {
  return resolveColorTheme(readColorTheme(), systemDark()?.matches ?? false);
}

/** Applies a stored choice to <html>; without one, CSS follows the system theme. */
export function applyStoredColorTheme(): void {
  const stored = readColorTheme();
  if (stored) document.documentElement.dataset.theme = stored;
  else delete document.documentElement.dataset.theme;
}

export function setColorTheme(theme: ColorTheme): void {
  writeColorTheme(theme);
  document.documentElement.dataset.theme = theme;
  listeners.forEach((listener) => listener());
}

/** The effective theme, shared by every component on the page. */
export function useColorTheme(): ColorTheme {
  return useSyncExternalStore(subscribe, getSnapshot);
}

/** The ⋯ menu entry that switches to the other theme. */
export function themeMenuItem(theme: ColorTheme): MenuItem {
  const next = toggleColorTheme(theme);
  return { label: `Switch to ${next} theme`, icon: next === "dark" ? "moon" : "sun", onSelect: () => setColorTheme(next) };
}
