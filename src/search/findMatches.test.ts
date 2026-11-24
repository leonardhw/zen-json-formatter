import { describe, expect, it } from "vitest";
import { findMatches, MAX_MATCHES, type FindOptions } from "./findMatches";
import {
  closeFind, currentMatchIndex, cycleFindScope, initialFindState, openFind, setFindQuery, stepFindMatch, toggleFindOption,
} from "./findState";

const DOC = '{\n  "id": 7,\n  "grid": "id-ID",\n  "Name": "Idris",\n  "ok": true\n}';
const options = (overrides: Partial<FindOptions> = {}): FindOptions =>
  ({ caseSensitive: false, regex: false, scope: "all", ...overrides });
const texts = (text: string, query: string, opts?: Partial<FindOptions>) => {
  const result = findMatches(text, query, options(opts));
  return result.status === "ok" ? result.matches.map((m) => text.slice(m.from, m.to)) : result;
};

describe("findMatches", () => {
  it("is empty for an empty query", () => {
    expect(findMatches(DOC, "", options())).toEqual({ status: "empty" });
  });

  it("finds every occurrence case-insensitively by default", () => {
    expect(texts(DOC, "id")).toEqual(["id", "id", "id", "ID", "Id"]);
  });

  it("respects match case", () => {
    expect(texts(DOC, "id", { caseSensitive: true })).toEqual(["id", "id", "id"]);
  });

  it("treats the query literally unless regex is on", () => {
    expect(texts('{"a":"x.y","b":"xzy"}', "x.y")).toEqual(["x.y"]);
    expect(texts('{"a":"x.y","b":"xzy"}', "x.y", { regex: true })).toEqual(["x.y", "xzy"]);
  });

  it("reports an invalid regex instead of throwing", () => {
    const result = findMatches(DOC, "(", options({ regex: true }));
    expect(result.status).toBe("invalid");
  });

  it("limits the search to keys or values", () => {
    expect(texts(DOC, "id", { scope: "keys" })).toEqual(["id", "id"]); // "id" and "grid"
    expect(texts(DOC, "id", { scope: "values" })).toEqual(["id", "ID", "Id"]);
    expect(texts(DOC, "true", { scope: "values" })).toEqual(["true"]);
    expect(texts(DOC, "7", { scope: "keys" })).toEqual([]);
  });

  it("does not match the quotes of strings in key/value scope", () => {
    expect(texts(DOC, '"', { scope: "values" })).toEqual([]);
  });

  it("skips zero-width regex matches and caps the match count", () => {
    expect(texts("abc", "^", { regex: true })).toEqual([]);
    const result = findMatches("a".repeat(MAX_MATCHES + 5), "a", options());
    expect(result).toMatchObject({ status: "ok", truncated: true });
    if (result.status === "ok") expect(result.matches).toHaveLength(MAX_MATCHES);
  });
});

describe("findState", () => {
  it("opens with a single-line selection as the query", () => {
    expect(openFind(initialFindState, "Jakarta")).toMatchObject({ open: true, query: "Jakarta" });
    expect(openFind(setFindQuery(initialFindState, "x"), "a\nb")).toMatchObject({ open: true, query: "x" });
  });

  it("closing clears the query and leaves only-matching mode", () => {
    const state = toggleFindOption(setFindQuery(openFind(initialFindState), "x"), "onlyMatching");
    expect(closeFind(state)).toMatchObject({ open: false, query: "", onlyMatching: false });
  });

  it("steps through matches with wrap-around and resets on query change", () => {
    let state = setFindQuery(initialFindState, "x");
    state = stepFindMatch(state, -1, 3);
    expect(state.current).toBe(2);
    state = stepFindMatch(state, 1, 3);
    expect(state.current).toBe(0);
    expect(setFindQuery({ ...state, current: 2 }, "y").current).toBe(0);
    expect(currentMatchIndex({ ...state, current: 5 }, 2)).toBe(1);
    expect(currentMatchIndex(state, 0)).toBe(-1);
  });

  it("cycles scope and shows context by default", () => {
    expect(initialFindState.showContext).toBe(true);
    expect(cycleFindScope(cycleFindScope(cycleFindScope(initialFindState))).scope).toBe("all");
    expect(cycleFindScope(initialFindState).scope).toBe("keys");
  });
});
