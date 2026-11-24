import { describe, expect, it } from "vitest";
import {
  COLOR_THEME_STORAGE_KEY,
  readColorTheme,
  resolveColorTheme,
  toggleColorTheme,
  writeColorTheme,
} from "./colorTheme";

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe("color theme preference", () => {
  it("follows the system preference until the user picks a theme", () => {
    expect(resolveColorTheme(null, true)).toBe("dark");
    expect(resolveColorTheme(null, false)).toBe("light");
  });

  it("lets an explicit choice override the system preference", () => {
    expect(resolveColorTheme("light", true)).toBe("light");
    expect(resolveColorTheme("dark", false)).toBe("dark");
  });

  it("toggles between light and dark", () => {
    expect(toggleColorTheme("light")).toBe("dark");
    expect(toggleColorTheme("dark")).toBe("light");
  });

  it("round-trips a stored choice and ignores unknown values", () => {
    const storage = memoryStorage();
    expect(readColorTheme(storage)).toBeNull();
    writeColorTheme("dark", storage);
    expect(readColorTheme(storage)).toBe("dark");
    expect(readColorTheme(memoryStorage({ [COLOR_THEME_STORAGE_KEY]: "sepia" }))).toBeNull();
  });

  it("treats unavailable storage as no stored choice", () => {
    const broken = {
      getItem: () => { throw new Error("denied"); },
      setItem: () => { throw new Error("denied"); },
    };
    expect(readColorTheme(broken)).toBeNull();
    expect(() => writeColorTheme("dark", broken)).not.toThrow();
  });
});
