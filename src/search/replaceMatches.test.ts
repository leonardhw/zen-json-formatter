import { describe, expect, it } from "vitest";
import { findMatches, type FindOptions } from "./findMatches";
import { replaceMatches } from "./replaceMatches";

const base: FindOptions = { caseSensitive: false, regex: false, scope: "all" };

function run(text: string, query: string, replacement: string, options: Partial<FindOptions> = {}, which: "all" | number = "all") {
  const merged = { ...base, ...options };
  const result = findMatches(text, query, merged);
  if (result.status !== "ok") throw new Error("no matches");
  return replaceMatches(text, result.matches, query, merged, replacement, which);
}

describe("replaceMatches", () => {
  it("replaces every match, case-insensitively by default", () => {
    expect(run('{"a":"Cat","b":"cat"}', "cat", "dog")).toBe('{"a":"dog","b":"dog"}');
  });

  it("replaces only the chosen match", () => {
    expect(run("x1 x2 x3", "x", "y", {}, 1)).toBe("x1 y2 x3");
  });

  it("treats the replacement literally when regex is off ($1 stays $1)", () => {
    expect(run("a.b", ".", "$&$1")).toBe("a$&$1b");
  });

  it("expands $1 and $& in regex mode, and $$ is a dollar", () => {
    expect(run('"id": 7, "id": 8', '"id": (\\d)', "id=$1 [$&] $$", { regex: true }))
      .toBe('id=7 ["id": 7] $, id=8 ["id": 8] $');
  });

  it("keeps anchors working in regex mode", () => {
    expect(run("abcabc", "^abc", "X", { regex: true })).toBe("Xabc");
  });

  it("escapes quotes and newlines when replacing inside keys or values, so JSON stays valid", () => {
    const out = run('{"a":"say hi"}', "hi", 'he said "yo"\n', { scope: "values" });
    expect(JSON.parse(out)).toEqual({ a: 'say he said "yo"\n' });
    expect(run('{"hi":1}', "hi", 'a"b', { scope: "keys" })).toBe('{"a\\"b":1}');
  });

  it("also escapes when searching everything, if the match sits inside a string", () => {
    const out = run('{"city":"New York","n":1}', "New York", 'Jakarta "JKT"');
    expect(JSON.parse(out)).toEqual({ city: 'Jakarta "JKT"', n: 1 });
    expect(JSON.parse(run('{"New York":1}', "New York", 'a"b'))).toEqual({ 'a"b': 1 });
  });

  it("leaves the replacement raw when the match is structure, not string content", () => {
    expect(run("[1,2]", "1,2", "1, 2")).toBe("[1, 2]");
    expect(run('{"a":1}', ":1", ": 2")).toBe('{"a": 2}');
  });

  it("treats a match that includes a string's quotes as structure", () => {
    expect(run('{"a":"x"}', '"x"', "[1]")).toBe('{"a":[1]}');
  });

  it("returns the text unchanged for an out-of-range index or invalid regex", () => {
    expect(run("aaa", "a", "b", {}, 9)).toBe("aaa");
    expect(replaceMatches("aaa", [{ from: 0, to: 1 }], "(", { ...base, regex: true }, "b", "all")).toBe("aaa");
  });
});
