import { scanJsonTokens } from "../json/jsonTokens";
import { compileQuery, type FindOptions, type FindRange } from "./findMatches";

/** `$1`, `$&` and `$$` in a regex replacement, like String.replace. Unknown groups stay literal. */
function expandTemplate(template: string, match: RegExpExecArray): string {
  return template.replace(/\$(\$|&|\d{1,2})/g, (whole, token: string) => {
    if (token === "$") return "$";
    if (token === "&") return match[0];
    const group = Number(token);
    return group >= 1 && group < match.length ? match[group] ?? "" : whole;
  });
}

/** The regex match at exactly `range`, searched in the document and then in the range's own text (scoped finds). */
function matchAt(pattern: RegExp, text: string, range: FindRange): RegExpExecArray | null {
  const sticky = new RegExp(pattern.source, `${pattern.flags.replace("g", "")}y`);
  for (const [subject, offset] of [[text, range.from], [text.slice(range.from, range.to), 0]] as const) {
    sticky.lastIndex = offset;
    const match = sticky.exec(subject);
    if (match && match[0].length === range.to - range.from) return match;
  }
  return null;
}

export interface ReplaceEdit extends FindRange {
  insert: string;
}

/**
 * The edits that replace the given find matches (all, or the one at index `which`). In regex mode
 * the replacement may use `$1`/`$&`. When the match is string content (a keys/values scope, or inside quotes) the replacement is
 * written JSON-escaped, so a quote or newline cannot break the document.
 */
export function replacementEdits(
  text: string,
  matches: readonly FindRange[],
  query: string,
  options: FindOptions,
  replacement: string,
  which: "all" | number,
): ReplaceEdit[] {
  const pattern = options.regex ? compileQuery(query, options) : null;
  if (typeof pattern === "string") return [];
  if (which !== "all" && (which < 0 || which >= matches.length)) return [];
  const targets = which === "all" ? matches : matches.slice(which, which + 1);
  const strings = scanJsonTokens(text).filter((token) => token.kind === "key" || token.kind === "string");
  // A match inside a string's quotes is string content: a quote or newline in the replacement must be escaped.
  const insideString = (range: FindRange) =>
    strings.some((token) => range.from > token.from && range.to < token.to);
  return targets.map((range) => {
    const found = pattern ? matchAt(pattern, text, range) : null;
    const raw = found ? expandTemplate(replacement, found) : replacement;
    const escape = options.scope !== "all" || insideString(range);
    return { ...range, insert: escape ? JSON.stringify(raw).slice(1, -1) : raw };
  });
}

/** `text` with the replacement edits applied. */
export function replaceMatches(
  text: string,
  matches: readonly FindRange[],
  query: string,
  options: FindOptions,
  replacement: string,
  which: "all" | number,
): string {
  let result = "";
  let cursor = 0;
  for (const edit of replacementEdits(text, matches, query, options, replacement, which)) {
    result += text.slice(cursor, edit.from) + edit.insert;
    cursor = edit.to;
  }
  return result + text.slice(cursor);
}
