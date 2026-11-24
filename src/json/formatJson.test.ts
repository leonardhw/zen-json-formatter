import { describe, expect, it } from "vitest";
import { formatJson } from "./formatJson";

describe("formatJson", () => {
  it("formats valid JSON with two-space indentation", () => {
    expect(formatJson('{"user":{"id":7,"active":true}}')).toEqual({
      status: "valid",
      formatted: `{
  "user": {
    "id": 7,
    "active": true
  }
}`,
    });
  });

  it("formats arrays and primitive JSON values", () => {
    expect(formatJson("[1,true,null]")).toEqual({
      status: "valid",
      formatted: `[
  1,
  true,
  null
]`,
    });
    expect(formatJson('"ready"')).toEqual({
      status: "valid",
      formatted: '"ready"',
    });
  });

  it("minifies when indentation is zero", () => {
    expect(formatJson('{\n  "user": { "id": 7 },\n  "tags": [1, 2]\n}', 0)).toEqual({
      status: "valid",
      formatted: '{"user":{"id":7},"tags":[1,2]}',
    });
  });

  it("treats whitespace-only input as empty", () => {
    expect(formatJson("  \n\t ")).toEqual({ status: "empty" });
  });

  it("preserves invalid source text and returns the parser error", () => {
    const source = '{"broken": }';
    const result = formatJson(source);

    expect(result.status).toBe("invalid");
    if (result.status === "invalid") {
      expect(result.source).toBe(source);
      expect(result.error).toBeInstanceOf(SyntaxError);
    }
  });
});

