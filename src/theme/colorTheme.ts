export const COLOR_THEME_STORAGE_KEY = "zen-json-formatter.colorTheme";

export type ColorTheme = "light" | "dark";

interface ThemeStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; }

export function resolveColorTheme(stored: ColorTheme | null, systemPrefersDark: boolean): ColorTheme {
  return stored ?? (systemPrefersDark ? "dark" : "light");
}

export function toggleColorTheme(theme: ColorTheme): ColorTheme {
  return theme === "dark" ? "light" : "dark";
}

export function readColorTheme(storage: ThemeStorage = localStorage): ColorTheme | null {
  try {
    const value = storage.getItem(COLOR_THEME_STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch { return null; }
}

export function writeColorTheme(theme: ColorTheme, storage: ThemeStorage = localStorage): void {
  try { storage.setItem(COLOR_THEME_STORAGE_KEY, theme); }
  catch { /* the in-page attribute still applies the choice for this session */ }
}
