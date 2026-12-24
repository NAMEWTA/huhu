import { normalizeRelPath } from "@huhu/vault";

/** Pure string normalization shared with the live KnowledgeAccessGate. */
export const knowledgePathKey = (value: string) => value.normalize("NFC").toLowerCase();

type PathSyntax = Readonly<{ normalized: string; initial: string; parent: string }>;
declare const searchSyntaxBrand: unique symbol;
export type SearchPathSyntaxMemo = { readonly [searchSyntaxBrand]: true };

const MAX_ENTRIES = 16_384;
// Conservative UTF-16 text budget, in addition to the object/entry-count bound.
const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const memos = new WeakMap<SearchPathSyntaxMemo, { paths: Map<string, PathSyntax>; textBytes: number }>();

/** A single vault.search invocation owns this token, shared with its delivery
 * checks. No long-lived reader, path authorization or actual file identity is
 * retained. Unknown tokens cannot provide or populate descriptors. */
export function createSearchPathSyntaxMemo(): SearchPathSyntaxMemo {
  const token = Object.freeze({}) as SearchPathSyntaxMemo;
  memos.set(token, { paths: new Map(), textBytes: 0 });
  return token;
}

export function describeSearchPath(relative: string, token: SearchPathSyntaxMemo): PathSyntax {
  const memo = memos.get(token);
  const prior = memo?.paths.get(relative);
  if (prior) return prior;
  const normalized = normalizeRelPath(relative);
  const initial = knowledgePathKey(normalized);
  const slash = initial.lastIndexOf("/");
  const parent = slash < 0 ? "" : initial.slice(0, slash);
  const value = Object.freeze({ normalized, initial, parent });
  const bytes = 2 * (relative.length + normalized.length + initial.length + parent.length);
  if (memo && memo.paths.size < MAX_ENTRIES && memo.textBytes + bytes <= MAX_TEXT_BYTES) {
    memo.paths.set(relative, value);
    memo.textBytes += bytes;
  }
  return value;
}
