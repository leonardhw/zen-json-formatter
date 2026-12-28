/**
 * Writes a parsed document (lossless numbers included) in one of three layouts:
 * `pretty` (2-space indent, like JSON.stringify), `smart` (indented, but small containers stay
 * on one line) and `minified`. `keyOrder` reorders object keys at every depth (Sort).
 */

import { isRawNumber } from "./losslessJson";

export type JsonLayout = "pretty" | "smart" | "minified";

export interface SerializeOptions {
  layout: JsonLayout;
  keyOrder?: (keys: string[]) => string[];
}

/** Smart layout: lines are kept within this width where the structure allows. */
const SMART_WIDTH = 80;
const INDENT = "  ";

const collator = new Intl.Collator(undefined, { numeric: true });

/** Natural order: item2 before item10. */
export const sortKeysAscending = (keys: string[]) => [...keys].sort((a, b) => collator.compare(a, b));
export const sortKeysDescending = (keys: string[]) => [...keys].sort((a, b) => collator.compare(b, a));

type Container = unknown[] | Record<string, unknown>;

/** A `JSON.rawJSON` number is an object, but it is written as a scalar. */
const isContainer = (value: unknown): value is Container =>
  typeof value === "object" && value !== null && !isRawNumber(value);

const entriesOf = (value: Container, order: SerializeOptions["keyOrder"]): [string | null, unknown][] => {
  if (Array.isArray(value)) return value.map((item) => [null, item]);
  const keys = order ? order(Object.keys(value)) : Object.keys(value);
  return keys.map((key) => [key, value[key]]);
};

const keyPrefix = (key: string | null, separator: string) => (key === null ? "" : `${JSON.stringify(key)}${separator}`);
const brackets = (value: Container) => (Array.isArray(value) ? ["[", "]"] as const : ["{", "}"] as const);

function minified(value: unknown, order: SerializeOptions["keyOrder"]): string {
  if (!isContainer(value)) return JSON.stringify(value);
  const [open, close] = brackets(value);
  return open + entriesOf(value, order).map(([key, item]) => keyPrefix(key, ":") + minified(item, order)).join(",") + close;
}

function pretty(value: unknown, order: SerializeOptions["keyOrder"], indent: string): string {
  if (!isContainer(value)) return JSON.stringify(value);
  const [open, close] = brackets(value);
  const entries = entriesOf(value, order);
  if (entries.length === 0) return open + close;
  const inner = indent + INDENT;
  const lines = entries.map(([key, item]) => inner + keyPrefix(key, ": ") + pretty(item, order, inner));
  return `${open}\n${lines.join(",\n")}\n${indent}${close}`;
}

/** `{ "a": 1, "b": [1, 2] }` / `[1, 2]`: spaces inside braces, none inside brackets. */
function inline(value: unknown, order: SerializeOptions["keyOrder"]): string {
  if (!isContainer(value)) return JSON.stringify(value);
  const entries = entriesOf(value, order);
  const [open, close] = brackets(value);
  if (entries.length === 0) return open + close;
  const body = entries.map(([key, item]) => keyPrefix(key, ": ") + inline(item, order)).join(", ");
  return Array.isArray(value) ? `[${body}]` : `{ ${body} }`;
}

/**
 * Whether a container may sit on one line: all its children are scalars, or it is an array whose
 * children are such containers (a matrix or a short list of records). Objects holding containers
 * always break, so the structure stays visible.
 */
function mayInline(value: Container, order: SerializeOptions["keyOrder"]): boolean {
  const children = entriesOf(value, order).map(([, item]) => item);
  if (children.every((item) => !isContainer(item))) return true;
  return Array.isArray(value) && children.every((item) => !isContainer(item) || entriesOf(item, order).every(([, child]) => !isContainer(child)));
}

function smart(value: unknown, order: SerializeOptions["keyOrder"], indent: string, used: number): string {
  if (!isContainer(value)) return JSON.stringify(value);
  const [open, close] = brackets(value);
  const entries = entriesOf(value, order);
  if (entries.length === 0) return open + close;
  if (mayInline(value, order)) {
    const text = inline(value, order);
    if (used + text.length <= SMART_WIDTH) return text;
  }
  const inner = indent + INDENT;
  const lines = entries.map(([key, item], index) => {
    const prefix = inner + keyPrefix(key, ": ");
    const comma = index < entries.length - 1 ? 1 : 0;
    return prefix + smart(item, order, inner, prefix.length + comma);
  });
  return `${open}\n${lines.join(",\n")}\n${indent}${close}`;
}

export function serializeJson(value: unknown, { layout, keyOrder }: SerializeOptions): string {
  if (layout === "minified") return minified(value, keyOrder);
  if (layout === "pretty") return pretty(value, keyOrder, "");
  return smart(value, keyOrder, "", 0);
}
