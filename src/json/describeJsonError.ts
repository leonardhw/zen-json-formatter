export interface JsonErrorDescription {
  message: string;
  line?: number;
  column?: number;
}

/** Where engines put the location: V8 "in JSON at position 33 (line 1 column 34)", Firefox "at line 1 column 34 of the JSON data". */
const LOCATION_FRAGMENTS = [
  /\s+(?:in JSON\s+)?at position \d+(?:\s*\(line \d+ column \d+\))?/i,
  /\s+at line \d+ column \d+ of the JSON data/i,
];

/**
 * The parser's message with its location removed (it is returned as line/column instead, so the
 * status bar shows it once), plus that location: from the message, or found in `source`.
 */
export function describeJsonError(
  error: Error,
  source: string,
): JsonErrorDescription {
  const message = LOCATION_FRAGMENTS.reduce((text, fragment) => text.replace(fragment, ""), error.message).trim();
  const firefoxLocation = error.message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  if (firefoxLocation) {
    return {
      message,
      line: Number(firefoxLocation[1]),
      column: Number(firefoxLocation[2]),
    };
  }

  const positionMatch = error.message.match(/position\s+(\d+)/i);
  const located = positionMatch ? Number(positionMatch[1]) : locateJsonError(source);
  if (located === undefined) {
    return { message };
  }

  const position = Math.min(located, source.length);
  const preceding = source.slice(0, position);
  const lines = preceding.split("\n");

  return {
    message,
    line: lines.length,
    column: lines.at(-1)!.length + 1,
  };
}


/** The parser message without engine boilerplate, plus the location: `Expected "," or "}" at line 7, column 7`. */
export function summarizeJsonError({ message, line, column }: JsonErrorDescription): string {
  const cleaned = message
    .replace(/^JSON\.parse:\s*/i, "")
    .replace(/, .* is not valid JSON$/s, "")
    .replace(/'([^']{1,3})'/g, '"$1"');
  const sentence = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return line !== undefined && column !== undefined ? `${sentence} at line ${line}, column ${column}` : sentence;
}

const LITERAL = /true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;

/**
 * Offset of the first character that breaks the JSON grammar, or undefined when the text is
 * valid (or too deeply nested to check). V8 often reports only "… is not valid JSON" without a
 * position, so the error line is found here instead.
 */
export function locateJsonError(text: string): number | undefined {
  let index = 0;
  const fail = (): never => { throw index; };
  const space = () => { while (index < text.length && " \t\n\r".includes(text[index])) index += 1; };
  const string = () => {
    index += 1;
    while (index < text.length) {
      const char = text[index];
      if (char === '"') { index += 1; return; }
      if (char < " ") fail();
      index += char === "\\" ? 2 : 1;
    }
    fail();
  };
  const value = (): void => {
    space();
    const char = text[index];
    if (char === "{" || char === "[") {
      const close = char === "{" ? "}" : "]";
      index += 1;
      space();
      if (text[index] === close) { index += 1; return; }
      for (;;) {
        if (close === "}") {
          space();
          if (text[index] !== '"') fail();
          string();
          space();
          if (text[index] !== ":") fail();
          index += 1;
        }
        value();
        space();
        if (text[index] === ",") { index += 1; continue; }
        if (text[index] === close) { index += 1; return; }
        fail();
      }
    }
    if (char === '"') return string();
    LITERAL.lastIndex = index;
    const literal = LITERAL.exec(text);
    if (!literal) fail();
    index += literal![0].length;
  };
  try {
    value();
    space();
    if (index < text.length) fail();
    return undefined;
  } catch (thrown) {
    if (typeof thrown === "number") return Math.min(thrown, text.length);
    return undefined; // RangeError: nested deeper than the call stack allows
  }
}
