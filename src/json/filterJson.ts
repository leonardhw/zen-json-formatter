import { compileQuery, type FindOptions, type FindRange } from "../search/findMatches";
import { parseDocument } from "./formatJson";
import { isJsonNumber, isRawNumber, numberText } from "./losslessJson";

export interface JsonFilterOptions extends FindOptions {
  /** Variant B: also show the matching record's other fields, with nested ones folded. */
  context: boolean;
}

export type JsonFilterResult =
  | { status: "inactive" }
  | { status: "invalid" }
  | { status: "bad-query"; message: string }
  | { status: "no-match" }
  | {
    status: "match";
    /** Read-only view text: pretty JSON plus `// [n]` comments giving pruned elements' original indices. */
    text: string;
    /** The same result as plain JSON, for copying. */
    json: string;
    /** Ranges in `text` to fold initially (context siblings in variant B). */
    folds: FindRange[];
  };

type Kept =
  | { kind: "leaf"; value: unknown; fold: boolean }
  | { kind: "object"; entries: [string, Kept][] }
  | { kind: "array"; items: [number, Kept][]; pruned: boolean };

const isContainer = (value: unknown): value is object => typeof value === "object" && value !== null && !isRawNumber(value);
const isEmpty = (value: object) => Object.keys(value).length === 0;

function primitiveText(value: unknown): string {
  if (isJsonNumber(value)) return numberText(value);
  return typeof value === "string" ? value : String(value);
}

/**
 * Prunes the document to the parts that match. Key matches keep their whole subtree. With
 * `context`, an object inside an array element (a "record") or the direct parent of a matching
 * value also keeps its other fields, so you see who the match belongs to.
 */
function pruneTree(root: unknown, test: (text: string) => boolean, options: JsonFilterOptions): Kept | null {
  const keys = options.scope !== "values", values = options.scope !== "keys";
  const prune = (value: unknown, inRecord: boolean): Kept | null => {
    if (!isContainer(value)) return values && test(primitiveText(value)) ? { kind: "leaf", value, fold: false } : null;
    if (Array.isArray(value)) {
      const items = value.flatMap((item, index): [number, Kept][] => {
        const kept = prune(item, true);
        return kept ? [[index, kept]] : [];
      });
      return items.length ? { kind: "array", items, pruned: items.length < value.length } : null;
    }
    const kept = new Map<string, Kept>();
    let directValueMatch = false;
    for (const [key, child] of Object.entries(value)) {
      if (keys && test(key)) {
        kept.set(key, { kind: "leaf", value: child, fold: false });
        if (!isContainer(child)) directValueMatch = true;
        continue;
      }
      const result = prune(child, inRecord);
      if (!result) continue;
      kept.set(key, result);
      if (!isContainer(child)) directValueMatch = true;
    }
    if (!kept.size) return null;
    const withContext = options.context && (inRecord || directValueMatch);
    const entries = Object.entries(value).flatMap(([key, child]): [string, Kept][] => {
      const match = kept.get(key);
      if (match) return [[key, match]];
      return withContext ? [[key, { kind: "leaf", value: child, fold: isContainer(child) && !isEmpty(child) }]] : [];
    });
    return { kind: "object", entries };
  };
  return prune(root, false);
}

function toValue(node: Kept): unknown {
  if (node.kind === "leaf") return node.value;
  if (node.kind === "array") return node.items.map(([, item]) => toValue(item));
  return Object.fromEntries(node.entries.map(([key, item]) => [key, toValue(item)]));
}

/** Pretty-prints the pruned tree with index comments, recording fold ranges. */
function render(root: Kept): { text: string; folds: FindRange[] } {
  let text = "";
  const folds: FindRange[] = [];
  const write = (node: Kept, indent: string, prefix: string, suffix: string, indexComment?: number) => {
    const comment = indexComment === undefined ? "" : ` // [${indexComment}]`;
    if (node.kind === "leaf") {
      const body = JSON.stringify(node.value, null, 2).replaceAll("\n", `\n${indent}`);
      const start = text.length + indent.length + prefix.length;
      text += `${indent}${prefix}${body}${suffix}`;
      if (node.fold) folds.push({ from: start + 1, to: start + body.length - 1 });
      return;
    }
    const inner = indent + "  ";
    if (node.kind === "object") {
      text += `${indent}${prefix}{${comment}\n`;
      node.entries.forEach(([key, child], index) => {
        write(child, inner, `${JSON.stringify(key)}: `, index < node.entries.length - 1 ? "," : "");
        text += "\n";
      });
      text += `${indent}}${suffix}`;
      return;
    }
    text += `${indent}${prefix}[\n`;
    node.items.forEach(([original, child], index) => {
      const comma = index < node.items.length - 1 ? "," : "";
      if (node.pruned && child.kind === "object") {
        write(child, inner, "", comma, original);
      } else {
        if (node.pruned) text += `${inner}// [${original}]\n`;
        write(child, inner, "", comma);
      }
      text += "\n";
    });
    text += `${indent}]${suffix}`;
  };
  write(root, "", "", "");
  return { text, folds };
}

export function filterJson(source: string, query: string, options: JsonFilterOptions): JsonFilterResult {
  if (query.trim() === "") return { status: "inactive" };
  const pattern = compileQuery(query, options);
  if (typeof pattern === "string") return { status: "bad-query", message: pattern };
  let parsed: unknown;
  try {
    parsed = parseDocument(source);
  } catch {
    return { status: "invalid" };
  }
  const single = new RegExp(pattern.source, pattern.flags.replace("g", ""));
  const kept = pruneTree(parsed, (text) => single.test(text), options);
  if (!kept) return { status: "no-match" };
  return { status: "match", ...render(kept), json: JSON.stringify(toValue(kept), null, 2) };
}
