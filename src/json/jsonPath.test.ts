import { describe, expect, it } from "vitest";
import { containerPaths, formatJsonPath, jsonPathAt, maxFoldLevel, summarizeFold, valueRanges } from "./jsonPath";
import { scanJsonTokens } from "./jsonTokens";

const DOC = `{
  "users": [
    { "id": 1, "name": "Ann" },
    {
      "id": 2,
      "address": { "city": "Jakarta", "zip": "40001" }
    }
  ],
  "meta": { "next": null, "odd key": true }
}`;

const at = (needle: string, text = DOC) => jsonPathAt(text, text.indexOf(needle) + 1);

describe("scanJsonTokens", () => {
  it("separates keys from string values and classifies numbers and literals", () => {
    const tokens = scanJsonTokens('{"a": "b", "n": -1.5e3, "t": true, "z": null}');
    const text = '{"a": "b", "n": -1.5e3, "t": true, "z": null}';
    expect(tokens.filter((t) => t.kind !== "punct").map((t) => [t.kind, text.slice(t.from, t.to)])).toEqual([
      ["key", '"a"'], ["string", '"b"'], ["key", '"n"'], ["number", "-1.5e3"],
      ["key", '"t"'], ["literal", "true"], ["key", '"z"'], ["literal", "null"],
    ]);
  });

  it("handles escaped quotes, comments and unterminated strings without throwing", () => {
    const text = '{"a\\"b": "x" // [2]\n "open';
    const kinds = scanJsonTokens(text).map((t) => t.kind);
    expect(kinds).toEqual(["punct", "key", "punct", "string", "comment", "string"]);
  });
});

describe("jsonPathAt", () => {
  it("finds the path of values, keys and array elements", () => {
    expect(at('"Ann"')).toEqual(["users", 0, "name"]);
    expect(at('"Jakarta"')).toEqual(["users", 1, "address", "city"]);
    expect(at('"zip"')).toEqual(["users", 1, "address", "zip"]);
    expect(at("null")).toEqual(["meta", "next"]);
    expect(at('"odd key"')).toEqual(["meta", "odd key"]);
    expect(jsonPathAt(DOC, 0)).toEqual([]);
  });

  it("uses original indices from // [n] comments in pruned arrays", () => {
    const pruned = '{\n  "users": [\n    { // [7]\n      "name": "Ann"\n    },\n    // [9]\n    "x"\n  ]\n}';
    expect(at('"Ann"', pruned)).toEqual(["users", 7, "name"]);
    expect(at('"x"', pruned)).toEqual(["users", 9]);
  });

  it("tolerates invalid JSON", () => {
    expect(at('"b"', '{"a": {"b": ')).toEqual(["a", "b"]);
  });
});

describe("formatJsonPath", () => {
  it("formats identifiers, indices and quoted keys", () => {
    expect(formatJsonPath(["users", 2, "address", "city"])).toBe("$.users[2].address.city");
    expect(formatJsonPath(["meta", "odd key"])).toBe('$.meta["odd key"]');
    expect(formatJsonPath([])).toBe("$");
  });
});

describe("containerPaths", () => {
  it("maps every opening bracket to its container's path", () => {
    const text = '{"a":[{"b":1},[2]],"c":{}}';
    const paths = containerPaths(text);
    expect([...paths.entries()].map(([offset, path]) => [text[offset], path])).toEqual([
      ["{", "$"], ["[", "$.a"], ["{", "$.a[0]"], ["[", "$.a[1]"], ["{", "$.c"],
    ]);
  });
});

describe("summarizeFold", () => {
  it("counts direct keys and items, ignoring nested ones and commas in strings", () => {
    expect(summarizeFold("{", '\n  "a": 1,\n  "b": {"x": 1, "y": 2},\n  "c": "p,q"\n')).toBe("3 keys");
    expect(summarizeFold("[", "\n  1\n")).toBe("1 item");
    expect(summarizeFold("[", "[1,2],[3]")).toBe("2 items");
    expect(summarizeFold("{", " ")).toBe("0 keys");
    expect(summarizeFold("[", '\n  // [4]\n  "x"\n')).toBe("1 item");
  });
});

describe("maxFoldLevel", () => {
  it("is the deepest nesting of a non-empty container below the root", () => {
    expect(maxFoldLevel("")).toBe(0);
    expect(maxFoldLevel("42")).toBe(0);
    expect(maxFoldLevel('{"a": 1}')).toBe(0);
    expect(maxFoldLevel('{"a": {"b": 1}}')).toBe(1);
    expect(maxFoldLevel('{"a": [{"b": [1]}], "c": {}}')).toBe(3);
    expect(maxFoldLevel('{"a": {}, "b": []}')).toBe(0);
    expect(maxFoldLevel('{"a": "{[{["}')).toBe(0);
  });
});

describe("valueRanges", () => {
  it("maps every value's path to its text, starting at its key", () => {
    const text = '{\n  "id": 1,\n  "roles": [\n    "admin"\n  ],\n  "odd key": {"x": null}\n}';
    const ranges = valueRanges(text);
    const slice = (path: string) => { const range = ranges.get(path)!; return text.slice(range.from, range.to); };
    expect(slice("$")).toBe(text);
    expect(slice("$.id")).toBe('"id": 1');
    expect(slice("$.roles")).toBe('"roles": [\n    "admin"\n  ]');
    expect(slice("$.roles[0]")).toBe('"admin"');
    expect(slice('$["odd key"]')).toBe('"odd key": {"x": null}');
    expect(slice('$["odd key"].x')).toBe('"x": null');
  });
});
