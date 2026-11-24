import { describe, expect, it } from "vitest";
import { describeJsonError, locateJsonError, summarizeJsonError } from "./describeJsonError";

describe("describeJsonError", () => {
  it("derives one-based line and column from a parser position", () => {
    const source = '{\n"x": 1,\n}';

    expect(
      describeJsonError(
        new SyntaxError("Unexpected token } in JSON at position 10"),
        source,
      ),
    ).toEqual({
      message: "Unexpected token }",
      line: 3,
      column: 1,
    });
  });

  it.each([
    // Chrome / V8
    ["Expected ',' or '}' after property value in JSON at position 33 (line 1 column 34)", "Expected ',' or '}' after property value"],
    ["Unexpected non-whitespace character after JSON at position 33 (line 1 column 34)", "Unexpected non-whitespace character after JSON"],
    ["Bad control character in string literal in JSON at position 33 (line 1 column 34)", "Bad control character in string literal"],
    ["Unterminated string in JSON at position 33", "Unterminated string"],
    // Firefox
    ["JSON.parse: expected ',' or '}' after property value in object at line 1 column 34 of the JSON data",
      "JSON.parse: expected ',' or '}' after property value in object"],
    ["JSON.parse: unexpected non-whitespace character after JSON data at line 1 column 34 of the JSON data",
      "JSON.parse: unexpected non-whitespace character after JSON data"],
  ])("keeps the location out of the message so it is shown once: %s", (raw, message) => {
    const source = '{"a": 1, "b": [true, false], "c": 2 "d": 3}';
    expect(describeJsonError(new SyntaxError(raw), source)).toEqual({ message, line: 1, column: 34 });
    expect(summarizeJsonError(describeJsonError(new SyntaxError(raw), source)).match(/line \d+/g)).toEqual(["line 1"]);
  });

  it("uses line and column already supplied by Firefox", () => {
    expect(
      describeJsonError(
        new SyntaxError(
          "JSON.parse: expected property name or '}' at line 2 column 4 of the JSON data",
        ),
        "{}",
      ),
    ).toEqual({
      message: "JSON.parse: expected property name or '}'",
      line: 2,
      column: 4,
    });
  });

  it("finds the location itself when the parser message has none (V8's \"is not valid JSON\")", () => {
    expect(describeJsonError(new SyntaxError("Unexpected end of JSON input"), "{")).toEqual({
      message: "Unexpected end of JSON input", line: 1, column: 2,
    });
    expect(describeJsonError(new SyntaxError(`Unexpected token '}', "{"a":}" is not valid JSON`), '{\n  "a":}'))
      .toMatchObject({ line: 2, column: 7 });
    expect(describeJsonError(new SyntaxError("Something odd"), "{}")).toEqual({ message: "Something odd" });
  });
});


describe("summarizeJsonError", () => {
  it("drops parser boilerplate and appends the line and column", () => {
    expect(summarizeJsonError({ message: "Expected ',' or '}' after property value", line: 7, column: 7 }))
      .toBe('Expected "," or "}" after property value at line 7, column 7');
    expect(summarizeJsonError({ message: "JSON.parse: expected property name or '}'", line: 2, column: 4 }))
      .toBe('Expected property name or "}" at line 2, column 4');
    expect(summarizeJsonError({ message: "Unexpected token }", line: 3, column: 1 }))
      .toBe("Unexpected token } at line 3, column 1");
    expect(summarizeJsonError({ message: `Unexpected token 'x', "{x}" is not valid JSON`, line: 1, column: 2 }))
      .toBe('Unexpected token "x" at line 1, column 2');
    expect(summarizeJsonError({ message: `Unexpected token '{', ..."oken": tru{"users":["... is not valid JSON`, line: 1, column: 12 }))
      .toBe('Unexpected token "{" at line 1, column 12');
    expect(summarizeJsonError({ message: "Unexpected end of JSON input" })).toBe("Unexpected end of JSON input");
  });
});

describe("locateJsonError", () => {
  it("returns the offset of the first character that breaks the grammar", () => {
    expect(locateJsonError('{"a": [1, 2], "b": {"c": null}}')).toBeUndefined();
    expect(locateJsonError(' -1.5e3 ')).toBeUndefined();
    expect(locateJsonError('{"a": 1 "b": 2}')).toBe(8);
    expect(locateJsonError('[1, 2,]')).toBe(6);
    expect(locateJsonError('{"a": tru}')).toBe(6);
    expect(locateJsonError('{"a": "x\ny"}')).toBe(8);
    expect(locateJsonError('{"a": 1} x')).toBe(9);
    expect(locateJsonError('{"a": ')).toBe(6);
    expect(locateJsonError("[".repeat(100_000))).toBeUndefined();
  });
});
