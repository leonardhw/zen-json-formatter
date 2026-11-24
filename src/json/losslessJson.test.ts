import { describe, expect, it } from "vitest";
import { diffJson } from "../comparison/jsonDiff";
import { filterJson } from "./filterJson";
import { formatJson } from "./formatJson";
import { isRawNumber, numberText, parseJson, sameJsonNumber } from "./losslessJson";

// Real-world shapes: Twitter/Snowflake ids, money decimals, exponent and trailing-zero literals.
const SAMPLE = '{"id":12345678901234567890,"snowflake":1541815603606036480,"price":0.1000000000000000055511,"qty":1.0,"big":1e400,"tiny":5E-324,"neg":-0,"plain":42,"half":0.5}';

describe("lossless JSON numbers", () => {
  it("keeps every number literal exactly when formatting", () => {
    const result = formatJson(SAMPLE);
    expect(result.status).toBe("valid");
    if (result.status !== "valid") return;
    for (const literal of ["12345678901234567890", "1541815603606036480", "0.1000000000000000055511", "1.0", "1e400", "5E-324", "-0", "42", "0.5"]) {
      expect(result.formatted).toContain(`: ${literal}`);
    }
  });

  it("keeps number literals when minifying", () => {
    expect(formatJson(SAMPLE, 0)).toEqual({ status: "valid", formatted: SAMPLE });
  });

  it("keeps number literals inside stringified and escaped JSON", () => {
    expect(formatJson('"{\\"id\\":12345678901234567890}"', 0)).toEqual({ status: "valid", formatted: '{"id":12345678901234567890}' });
    expect(formatJson('{\\"id\\":12345678901234567890}', 0)).toEqual({ status: "valid", formatted: '{"id":12345678901234567890}' });
    expect(formatJson('{"payload":"{\\"id\\":12345678901234567890}"}', 0))
      .toEqual({ status: "valid", formatted: '{"payload":"{\\"id\\":12345678901234567890}"}' });
  });

  it("leaves safe numbers as plain numbers", () => {
    const value = parseJson('{"a":42,"b":0.5,"c":-3}') as Record<string, unknown>;
    expect(value).toEqual({ a: 42, b: 0.5, c: -3 });
  });

  it("exposes unsafe literals as raw numbers with their source text", () => {
    const value = parseJson('[12345678901234567890, 1.0]') as unknown[];
    expect(value.every(isRawNumber)).toBe(true);
    expect(value.map((item) => numberText(item as never))).toEqual(["12345678901234567890", "1.0"]);
  });

  it("compares numbers by value, exactly for big integers", () => {
    const [a, b, c, d] = parseJson("[12345678901234567890, 12345678901234567891, 1.0, 1]") as unknown[];
    expect(sameJsonNumber(a, a)).toBe(true);
    expect(sameJsonNumber(a, b)).toBe(false);
    expect(sameJsonNumber(c, d)).toBe(true);
  });

  it("filters on the literal text and keeps it in the result", () => {
    const options = { caseSensitive: false, regex: false, scope: "all", context: false } as const;
    expect(filterJson('{"items":[{"id":12345678901234567890},{"id":7}]}', "1234567890123456789", options))
      .toMatchObject({ status: "match", json: '{\n  "items": [\n    {\n      "id": 12345678901234567890\n    }\n  ]\n}' });
  });

  it("diffs big integers exactly and renders their literals", () => {
    const left = parseJson('{"id":12345678901234567890,"qty":1.0}');
    const right = parseJson('{"id":12345678901234567891,"qty":1}');
    const result = diffJson(left, right);
    expect(result.differences.map(({ kind, path }) => ({ kind, path }))).toEqual([{ kind: "value", path: "$.id" }]);
    expect(result.rows.map((row) => row.a)).toContain('  "id": 12345678901234567890,');
    expect(result.rows.map((row) => row.b)).toContain('  "id": 12345678901234567891,');
    expect(result.differences[0].message).toContain("12345678901234567890");
  });
});
