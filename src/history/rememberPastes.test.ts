import { describe, expect, it } from "vitest";
import {
  readRememberPastes,
  REMEMBER_PASTES_STORAGE_KEY,
  writeRememberPastes,
} from "./rememberPastes";

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe("remember pastes preference", () => {
  it("is off until the user turns it on", () => {
    expect(readRememberPastes(memoryStorage())).toBe(false);
    expect(readRememberPastes(memoryStorage({ [REMEMBER_PASTES_STORAGE_KEY]: "yes" }))).toBe(false);
  });

  it("round-trips the choice", () => {
    const storage = memoryStorage();
    writeRememberPastes(true, storage);
    expect(readRememberPastes(storage)).toBe(true);
    writeRememberPastes(false, storage);
    expect(readRememberPastes(storage)).toBe(false);
  });

  it("treats unavailable storage as off", () => {
    const broken = {
      getItem: () => { throw new Error("denied"); },
      setItem: () => { throw new Error("denied"); },
    };
    expect(readRememberPastes(broken)).toBe(false);
    expect(() => writeRememberPastes(true, broken)).not.toThrow();
  });
});
