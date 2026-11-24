import { scanJsonTokens } from "./jsonTokens";

export type JsonPathSegment = string | number;

interface Frame {
  type: "object" | "array";
  key?: string;
  index: number;
  fresh: boolean;
}

const INDEX_COMMENT = /^\/\/\s*\[(\d+)\]/;

function decodeKey(raw: string): string {
  try {
    return JSON.parse(raw) as string;
  } catch {
    return raw.replace(/^"|"$/g, "");
  }
}

function framePath(frames: readonly Frame[]): JsonPathSegment[] {
  const path: JsonPathSegment[] = [];
  for (const frame of frames) {
    if (frame.type === "array") path.push(frame.index);
    else if (frame.key !== undefined) path.push(frame.key);
    else break;
  }
  return path;
}

/**
 * Walks the tokens of `text` up to `until`, tracking which object key / array index each
 * nesting level is at. `onOpen` is called for every `{`/`[` with the path of that container.
 */
function walk(text: string, until: number, onOpen?: (offset: number, path: JsonPathSegment[]) => void): Frame[] {
  const frames: Frame[] = [];
  for (const token of scanJsonTokens(text)) {
    if (token.from >= until) break;
    const top = frames.at(-1);
    if (token.kind === "punct") {
      const char = text[token.from];
      if (char === "{" || char === "[") {
        if (top) top.fresh = false;
        onOpen?.(token.from, framePath(frames));
        frames.push({ type: char === "{" ? "object" : "array", index: 0, fresh: true });
      } else if (char === "}" || char === "]") {
        frames.pop();
      } else if (char === "," && top) {
        if (top.type === "array") top.index += 1;
        else top.key = undefined;
        top.fresh = false;
      }
      continue;
    }
    if (token.kind === "comment") {
      const match = INDEX_COMMENT.exec(text.slice(token.from, token.to));
      if (!match || !top) continue;
      if (top.type === "array") top.index = Number(match[1]);
      else if (top.fresh && frames.at(-2)?.type === "array") frames.at(-2)!.index = Number(match[1]);
      continue;
    }
    if (!top) continue;
    if (token.kind === "key" && top.type === "object") top.key = decodeKey(text.slice(token.from, token.to));
    top.fresh = false;
  }
  return frames;
}

/**
 * The JSON path of the value at `offset` (e.g. ["users", 2, "address", "city"]). Tolerates
 * invalid JSON. Understands the `// [n]` index comments of the "only matching" view, so a
 * pruned array still reports the element's original index.
 */
export function jsonPathAt(text: string, offset: number): JsonPathSegment[] {
  // Scan to the end of the line so a key under the cursor sees its ":".
  const lineEnd = text.indexOf("\n", offset);
  return framePath(walk(lineEnd === -1 ? text : text.slice(0, lineEnd), offset));
}

/** Maps the offset of every `{`/`[` to the path of that container, in one pass. */
export function containerPaths(text: string): Map<number, string> {
  const paths = new Map<number, string>();
  walk(text, text.length, (offset, path) => paths.set(offset, formatJsonPath(path)));
  return paths;
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** `$.users[2].address.city`; keys that are not identifiers use `["some key"]`. */
export function formatJsonPath(path: readonly JsonPathSegment[]): string {
  return path.reduce<string>((result, segment) =>
    typeof segment === "number" ? `${result}[${segment}]`
    : IDENTIFIER.test(segment) ? `${result}.${segment}`
    : `${result}[${JSON.stringify(segment)}]`, "$");
}

/** "4 keys" / "1 item": the number of direct entries in a folded `{…}` or `[…]` body. */
export function summarizeFold(open: string, body: string): string {
  let depth = 0, commas = 0, empty = true;
  for (const token of scanJsonTokens(body)) {
    if (token.kind === "comment") continue;
    empty = false;
    const char = token.kind === "punct" ? body[token.from] : "";
    if (char === "{" || char === "[") depth += 1;
    else if (char === "}" || char === "]") depth -= 1;
    else if (char === "," && depth === 0) commas += 1;
  }
  const count = empty ? 0 : commas + 1;
  const noun = open === "[" ? "item" : "key";
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** The deepest "fold to level" that folds anything: nesting of the deepest non-empty container (root = 0). */
export function maxFoldLevel(text: string): number {
  const tokens = scanJsonTokens(text).filter((token) => token.kind !== "comment");
  let depth = 0, max = 0;
  tokens.forEach((token, index) => {
    const char = token.kind === "punct" ? text[token.from] : "";
    if (char === "{" || char === "[") {
      const next = tokens[index + 1];
      const nextChar = next?.kind === "punct" ? text[next.from] : "";
      if (next && nextChar !== "}" && nextChar !== "]") max = Math.max(max, depth);
      depth += 1;
    } else if (char === "}" || char === "]") {
      depth = Math.max(0, depth - 1);
    }
  });
  return max;
}

interface RangeFrame {
  type: "object" | "array";
  path: JsonPathSegment[];
  from: number;
  key?: string;
  keyFrom?: number;
  index: number;
}

/**
 * The text range of every value, keyed by its `formatJsonPath` path. An object member's range
 * starts at its key, so `"id": 1` is one range. Tolerates invalid JSON like `jsonPathAt`.
 */
export function valueRanges(text: string): Map<string, { from: number; to: number }> {
  const ranges = new Map<string, { from: number; to: number }>();
  const frames: RangeFrame[] = [];
  const child = (from: number): { path: JsonPathSegment[]; from: number } => {
    const top = frames.at(-1);
    if (!top) return { path: [], from };
    if (top.type === "array") return { path: [...top.path, top.index], from };
    return { path: [...top.path, top.key ?? ""], from: top.keyFrom ?? from };
  };
  for (const token of scanJsonTokens(text)) {
    const top = frames.at(-1);
    if (token.kind === "comment") continue;
    if (token.kind === "key" && top?.type === "object") {
      top.key = decodeKey(text.slice(token.from, token.to));
      top.keyFrom = token.from;
    } else if (token.kind === "punct") {
      const char = text[token.from];
      if (char === "{" || char === "[") {
        const { path, from } = child(token.from);
        frames.push({ type: char === "{" ? "object" : "array", path, from, index: 0 });
      } else if (char === "}" || char === "]") {
        const frame = frames.pop();
        if (frame) ranges.set(formatJsonPath(frame.path), { from: frame.from, to: token.to });
      } else if (char === "," && top) {
        if (top.type === "array") top.index += 1;
        else top.key = top.keyFrom = undefined;
      }
    } else {
      const { path, from } = child(token.from);
      ranges.set(formatJsonPath(path), { from, to: token.to });
    }
  }
  return ranges;
}
