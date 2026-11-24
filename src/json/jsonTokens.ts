/**
 * A tolerant single-pass JSON scanner. It never throws: on invalid input it still reports the
 * strings, numbers and literals it can see, so find and path lookup keep working while the
 * user is mid-edit. `// …` line comments are skipped (the "only matching" view uses them).
 */

export type JsonTokenKind = "key" | "string" | "number" | "literal" | "punct" | "comment";

export interface JsonToken {
  kind: JsonTokenKind;
  from: number;
  to: number;
}

const QUOTE = 34, BACKSLASH = 92, SLASH = 47, NEWLINE = 10, COLON = 58;

const isSpace = (code: number) => code === 32 || code === 9 || code === 10 || code === 13;
const isNumberChar = (code: number) =>
  (code >= 48 && code <= 57) || code === 45 || code === 43 || code === 46 || code === 101 || code === 69;
const isWordChar = (code: number) => (code >= 97 && code <= 122) || (code >= 65 && code <= 90);

function stringEnd(text: string, from: number): number {
  let index = from + 1;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (code === BACKSLASH) index += 2;
    else if (code === QUOTE) return index + 1;
    else if (code === NEWLINE) return index; // unterminated: stop at the line end
    else index += 1;
  }
  return text.length;
}

function nextNonSpace(text: string, from: number): number {
  let index = from;
  while (index < text.length && isSpace(text.charCodeAt(index))) index += 1;
  return index;
}

export function scanJsonTokens(text: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let index = 0;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (isSpace(code)) {
      index += 1;
    } else if (code === QUOTE) {
      const to = stringEnd(text, index);
      const kind = text.charCodeAt(nextNonSpace(text, to)) === COLON ? "key" : "string";
      tokens.push({ kind, from: index, to });
      index = to;
    } else if (code === SLASH && text.charCodeAt(index + 1) === SLASH) {
      let to = text.indexOf("\n", index);
      if (to === -1) to = text.length;
      tokens.push({ kind: "comment", from: index, to });
      index = to;
    } else if (isNumberChar(code)) {
      let to = index + 1;
      while (to < text.length && isNumberChar(text.charCodeAt(to))) to += 1;
      tokens.push({ kind: "number", from: index, to });
      index = to;
    } else if (isWordChar(code)) {
      let to = index + 1;
      while (to < text.length && isWordChar(text.charCodeAt(to))) to += 1;
      tokens.push({ kind: "literal", from: index, to });
      index = to;
    } else {
      tokens.push({ kind: "punct", from: index, to: index + 1 });
      index += 1;
    }
  }
  return tokens;
}
