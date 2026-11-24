import { scanJsonTokens } from "../json/jsonTokens";

export type FindScope = "all" | "keys" | "values";

export interface FindOptions {
  caseSensitive: boolean;
  regex: boolean;
  scope: FindScope;
}

export interface FindRange {
  from: number;
  to: number;
}

export type FindResult =
  | { status: "empty" }
  | { status: "invalid"; message: string }
  | { status: "ok"; matches: FindRange[]; truncated: boolean };

/** Highlighting more than this many matches stops being useful and starts costing frames. */
export const MAX_MATCHES = 10_000;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Builds the matcher, or returns the reason a regex is invalid. */
export function compileQuery(query: string, options: Pick<FindOptions, "caseSensitive" | "regex">): RegExp | string {
  try {
    return new RegExp(options.regex ? query : escapeRegExp(query), options.caseSensitive ? "gu" : "giu");
  } catch (error) {
    return error instanceof Error ? error.message.replace(/^Invalid regular expression: /, "") : "Invalid pattern";
  }
}

function collect(pattern: RegExp, text: string, offset: number, into: FindRange[]): boolean {
  pattern.lastIndex = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    if (match[0] === "") {
      pattern.lastIndex += 1; // zero-width matches (e.g. /^/) would loop forever
      continue;
    }
    into.push({ from: offset + match.index, to: offset + match.index + match[0].length });
    if (into.length >= MAX_MATCHES) return true;
  }
  return false;
}

/**
 * Finds matches in the document text. Scope "all" searches the raw text like an editor;
 * "keys"/"values" search only inside key or value tokens, so `"id"` never matches `"grid": …`
 * values when looking for keys.
 */
export function findMatches(text: string, query: string, options: FindOptions): FindResult {
  if (query === "") return { status: "empty" };
  const pattern = compileQuery(query, options);
  if (typeof pattern === "string") return { status: "invalid", message: pattern };
  const matches: FindRange[] = [];
  if (options.scope === "all") {
    return { status: "ok", matches, truncated: collect(pattern, text, 0, matches) };
  }
  const wanted = options.scope === "keys"
    ? (kind: string) => kind === "key"
    : (kind: string) => kind === "string" || kind === "number" || kind === "literal";
  for (const token of scanJsonTokens(text)) {
    if (!wanted(token.kind)) continue;
    // Search the content of strings, not their quotes.
    const quoted = text.charCodeAt(token.from) === 34;
    const from = quoted ? token.from + 1 : token.from;
    const to = quoted && text.charCodeAt(token.to - 1) === 34 && token.to - 1 > token.from ? token.to - 1 : token.to;
    if (collect(pattern, text.slice(from, to), from, matches)) return { status: "ok", matches, truncated: true };
  }
  return { status: "ok", matches, truncated: false };
}
