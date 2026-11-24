import { describe, expect, it } from "vitest";
import { formatAge, formatSize, isValidJson, previewText } from "./historyLabels";

describe("history labels", () => {
  it("collapses whitespace and truncates the preview", () => {
    expect(previewText('{\n  "a": 1\n}')).toBe('{ "a": 1 }');
    expect(previewText("x".repeat(80), 10)).toBe(`${"x".repeat(9)}…`);
    expect(previewText(`{ ${"a ".repeat(1_000_000)}}`, 10)).toBe("{ a a a a…");
  });

  it("describes how long ago an entry was saved", () => {
    const now = new Date(2026, 10, 24, 12, 0).getTime(); // a Tuesday, local time
    expect(formatAge(now - 30_000, now)).toBe("just now");
    expect(formatAge(now - 3 * 60_000, now)).toBe("3 min ago");
    expect(formatAge(now - 2 * 60 * 60_000, now)).toBe("2 h ago");
    expect(formatAge(new Date(2026, 10, 23, 20, 0).getTime(), now)).toBe("16 h ago");
    expect(formatAge(new Date(2026, 10, 23, 9, 0).getTime(), now)).toBe("Yesterday");
    expect(formatAge(new Date(2026, 10, 20, 9, 0).getTime(), now)).toBe("Fri");
    expect(formatAge(new Date(2026, 10, 10, 9, 0).getTime(), now)).toBe("10 Nov");
  });

  it("formats sizes in bytes, KB and MB", () => {
    expect(formatSize("{}")).toBe("2 B");
    expect(formatSize("x".repeat(1536))).toBe("1.5 KB");
    expect(formatSize("x".repeat(2 * 1024 * 1024))).toBe("2.0 MB");
  });

  it("flags valid JSON", () => {
    expect(isValidJson('{"a":1}')).toBe(true);
    expect(isValidJson("{a:1}")).toBe(false);
    expect(isValidJson("  \n")).toBe(false);
  });
});
