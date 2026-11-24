import { describe, expect, it } from "vitest";
import type { FindOptions } from "../search/findMatches";
import { filterJson, type JsonFilterOptions } from "./filterJson";

const pretty = (value: unknown) => JSON.stringify(value, null, 2);
const opts = (overrides: Partial<JsonFilterOptions & FindOptions> = {}): JsonFilterOptions =>
  ({ caseSensitive: false, regex: false, scope: "all", context: false, ...overrides });

const USERS = JSON.stringify({
  users: [
    { id: 1, name: "Ann", email: "ann@example.com", roles: ["viewer"], address: { city: "Bandung", zip: "40001" } },
    { id: 2, name: "Budi", roles: ["admin"], address: { city: "Jakarta", zip: "10110" } },
    { id: 3, name: "Cita", email: "cita@example.com", roles: [], address: { city: "Jakarta", zip: "10220" } },
  ],
  meta: { total: 3 },
});

describe("filterJson (only matching)", () => {
  it("treats a blank query as no filter", () => {
    expect(filterJson('{"a":1}', "  ", opts())).toEqual({ status: "inactive" });
  });

  it("reports invalid source JSON and invalid regex", () => {
    expect(filterJson("{bad", "a", opts()).status).toBe("invalid");
    expect(filterJson('{"a":1}', "(", opts({ regex: true })).status).toBe("bad-query");
  });

  it("reports no match", () => {
    expect(filterJson('{"a":"b"}', "zzz", opts())).toEqual({ status: "no-match" });
  });

  it("keeps only matching values with their parent path (no context)", () => {
    const result = filterJson('{"user":{"name":"strings","age":3},"id":1}', "strings", opts());
    expect(result).toMatchObject({ status: "match", text: pretty({ user: { name: "strings" } }) });
  });

  it("matches keys case-insensitively and keeps the whole subtree", () => {
    const result = filterJson('{"Address":{"city":"x","zip":1},"name":"y"}', "addr", opts());
    expect(result).toMatchObject({ status: "match", text: pretty({ Address: { city: "x", zip: 1 } }) });
  });

  it("matches numbers, booleans and null and respects case, scope and regex", () => {
    const source = '{"items":[{"id":42},{"id":7},true,null]}';
    expect(filterJson(source, "42", opts())).toMatchObject({ json: pretty({ items: [{ id: 42 }] }) });
    expect(filterJson(source, "TRUE", opts())).toMatchObject({ json: pretty({ items: [true] }) });
    expect(filterJson(source, "null", opts())).toMatchObject({ json: pretty({ items: [null] }) });
    expect(filterJson(source, "TRUE", opts({ caseSensitive: true })).status).toBe("no-match");
    expect(filterJson(source, "id", opts({ scope: "values" })).status).toBe("no-match");
    expect(filterJson(source, "^4\\d$", opts({ regex: true }))).toMatchObject({ json: pretty({ items: [{ id: 42 }] }) });
  });

  it("variant A: keeps original array indices as comments when an array is pruned", () => {
    const result = filterJson(USERS, "jakarta", opts());
    expect(result).toMatchObject({ status: "match" });
    if (result.status !== "match") return;
    expect(result.text).toBe([
      "{",
      '  "users": [',
      "    { // [1]",
      '      "address": {',
      '        "city": "Jakarta"',
      "      }",
      "    },",
      "    { // [2]",
      '      "address": {',
      '        "city": "Jakarta"',
      "      }",
      "    }",
      "  ]",
      "}",
    ].join("\n"));
    expect(JSON.parse(result.json)).toEqual({ users: [{ address: { city: "Jakarta" } }, { address: { city: "Jakarta" } }] });
    expect(result.folds).toEqual([]);
  });

  it("variant A: primitive elements of a pruned array get a leading index comment", () => {
    const result = filterJson('{"tags":["a","bb","ab"]}', "b", opts());
    expect(result).toMatchObject({ text: '{\n  "tags": [\n    // [1]\n    "bb",\n    // [2]\n    "ab"\n  ]\n}' });
  });

  it("does not annotate arrays that kept every element", () => {
    const result = filterJson('{"tags":["ab","b"]}', "b", opts());
    expect(result).toMatchObject({ text: pretty({ tags: ["ab", "b"] }) });
  });

  it("variant B: shows the matching record's other fields and folds nested siblings", () => {
    const result = filterJson(USERS, "cita@", opts({ context: true }));
    expect(result).toMatchObject({ status: "match" });
    if (result.status !== "match") return;
    expect(JSON.parse(result.json)).toEqual({
      users: [{ id: 3, name: "Cita", email: "cita@example.com", roles: [], address: { city: "Jakarta", zip: "10220" } }],
    });
    expect(result.text.split("\n")[2]).toBe("    { // [2]");
    // roles is empty, so only address is folded: from after "{" to its closing "}".
    expect(result.folds).toHaveLength(1);
    const [fold] = result.folds;
    expect(result.text[fold.from - 1]).toBe("{");
    expect(result.text[fold.to]).toBe("}");
    expect(result.text.slice(fold.from, fold.to)).toContain('"zip": "10220"');
  });

  it("variant B: a match nested inside a record shows every level of the record", () => {
    const result = filterJson(USERS, "10110", opts({ context: true }));
    if (result.status !== "match") throw new Error(result.status);
    expect(JSON.parse(result.json)).toEqual({
      users: [{ id: 2, name: "Budi", roles: ["admin"], address: { city: "Jakarta", zip: "10110" } }],
    });
    expect(result.folds).toHaveLength(1); // roles
  });

  it("variant B: outside arrays, context is the match's parent object only", () => {
    const result = filterJson('{"meta":{"total":3,"next":null,"deep":{"x":1}},"other":1}', "total", opts({ context: true }));
    if (result.status !== "match") throw new Error(result.status);
    expect(JSON.parse(result.json)).toEqual({ meta: { total: 3, next: null, deep: { x: 1 } } });
  });

  it("keeps big numbers exact", () => {
    const result = filterJson('{"a":[{"id":12345678901234567890},{"id":1}]}', "12345", opts());
    expect(result).toMatchObject({ json: '{\n  "a": [\n    {\n      "id": 12345678901234567890\n    }\n  ]\n}' });
  });

  it("filters stringified JSON after unwrapping it", () => {
    expect(filterJson('"{\\"a\\":\\"x\\",\\"b\\":\\"y\\"}"', "y", opts())).toMatchObject({ json: pretty({ b: "y" }) });
  });
});
