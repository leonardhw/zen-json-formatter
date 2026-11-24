import { describe, expect, it } from "vitest";
import { diffJson } from "./jsonDiff";

const side = (rows: ReturnType<typeof diffJson>["rows"], name: "a" | "b") => rows.map((row) => row[name]);

describe("diffJson", () => {
  it("renders both sides with sorted keys so reordered objects are equal and aligned", () => {
    const result = diffJson({ b: 1, a: { d: true, c: null } }, { a: { c: null, d: true }, b: 1 });
    expect(result.differences).toEqual([]);
    expect(side(result.rows, "a")).toEqual([
      "{", '  "a": {', '    "c": null,', '    "d": true', "  },", '  "b": 1', "}",
    ]);
    expect(side(result.rows, "b")).toEqual(side(result.rows, "a"));
    expect(result.rows.map((row) => [row.lineA, row.lineB])).toEqual([1, 2, 3, 4, 5, 6, 7].map((n) => [n, n]));
  });

  it("classifies unequal values and incorrect types on the row where they appear", () => {
    const result = diffJson({ host: "x", amount: null, code: 200 }, { host: "y", amount: "10.00", code: 200 });
    expect(result.differences.map(({ kind, path, row }) => ({ kind, path, row }))).toEqual([
      { kind: "type", path: "$.amount", row: 1 },
      { kind: "value", path: "$.host", row: 3 },
    ]);
    expect(result.rows[1]).toMatchObject({ a: '  "amount": null,', b: '  "amount": "10.00",', differenceId: result.differences[0].id });
    expect(result.differences.every((item) => item.message.length > 0)).toBe(true);
  });

  it("pads the side missing a property with filler rows and keeps commas per side", () => {
    const result = diffJson({ a: 1 }, { a: 1, extra: { deep: [1, 2] } });
    expect(result.differences).toMatchObject([{
      kind: "missing", path: "$.extra", parent: "$", missingFrom: "a", row: 2,
      message: 'Missing property "extra" from the object on the left side',
    }]);
    expect(side(result.rows, "a")).toEqual(["{", '  "a": 1', null, null, null, null, null, null, "}"]);
    expect(side(result.rows, "b")).toEqual([
      "{", '  "a": 1,', '  "extra": {', '    "deep": [', "      1,", "      2", "    ]", "  }", "}",
    ]);
    expect(result.rows.slice(2, 8).every((row) => row.differenceId === result.differences[0].id)).toBe(true);
    expect(result.rows[2].lineA).toBeUndefined();
    expect(result.rows.at(-1)).toMatchObject({ lineA: 3, lineB: 9 });
  });

  it("compares arrays by index and reports missing elements", () => {
    const result = diffJson({ list: [1, 2, 3] }, { list: [1, 5] });
    expect(result.differences.map(({ kind, path, parent, missingFrom, message }) => ({ kind, path, parent, missingFrom, message })))
      .toEqual([
        { kind: "value", path: "$.list[1]", parent: undefined, missingFrom: undefined, message: "2 → 5" },
        { kind: "missing", path: "$.list[2]", parent: "$.list", missingFrom: "b", message: "3 is missing on the right" },
      ]);
    expect(result.rows.find((row) => row.a === "    3")?.b).toBeNull();
  });

  it("treats a container against a primitive as one type difference and quotes awkward keys", () => {
    const result = diffJson({ "X-Id": { a: 1 } }, { "X-Id": "1" });
    expect(result.differences).toMatchObject([{ kind: "type", path: '$["X-Id"]' }]);
    expect(side(result.rows, "a")).toEqual(["{", '  "X-Id": {', '    "a": 1', "  }", "}"]);
    expect(side(result.rows, "b")).toEqual(["{", '  "X-Id": "1"', null, null, "}"]);
  });

  it("describes mismatches with types and shortened values", () => {
    const [type, value, container] = diffJson(
      { a: null, b: "x", c: [1] },
      { a: "10.00", b: "y".repeat(80), c: { d: 1 } },
    ).differences;
    expect(type.message).toBe("null on the left, string on the right");
    expect(value.message).toBe(`"x" → "${"y".repeat(58)}…`);
    expect(container.message).toBe("array on the left, object on the right");
  });

  it("reports a root primitive change", () => {
    expect(diffJson(1, "1").differences).toMatchObject([{ kind: "type", path: "$", row: 0 }]);
  });
});
