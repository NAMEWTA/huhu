import { normalizeRelPath } from "@huhu/vault";

/** Pure string normalization shared with the live KnowledgeAccessGate. */
export const knowledgePathKey = (value: string) => value.normalize("NFC").toLowerCase();

type PathSyntax = Readonly<{ normalized: string; initial: string; parent: string }>;
declare const searchSyntaxBrand: unique symbol;
export type SearchPathSyntaxMemo = { readonly [searchSyntaxBrand]: true };

const MAX_ENTRIES = 16_384;
// Conservative UTF-16 text budget, in addition to the object/entry-count bound.
const MAX_TEXT_BYTES = 2 * 1024 * 1024;
type ParentHint = Readonly<{ raw: string; parent: string; bytes: number }>;
const memos = new WeakMap<
  SearchPathSyntaxMemo,
  { paths: Map<string, PathSyntax>; textBytes: number; hint?: ParentHint }
>();
// This deliberately narrow subset contains a single valid Windows/POSIX component. All other spellings
// pass through normalizeRelPath, including dot segments, reserved names, Unicode and unusual punctuation.
const SIMPLE_LEAF = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/;
const RESERVED_LEAF = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
const ASCII_PARENT = /^[\x20-\x7e]+$/;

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
  const hint = memo?.hint;
  const leaf =
    memo &&
    hint &&
    typeof relative === "string" &&
    memo.paths.size < MAX_ENTRIES &&
    memo.textBytes + 2 * (3 * relative.length + hint.parent.length) + hint.bytes <= MAX_TEXT_BYTES &&
    relative.length - hint.raw.length <= 255 &&
    relative.startsWith(hint.raw)
      ? relative.slice(hint.raw.length)
      : undefined;
  let normalized: string, initial: string, parent: string;
  let nextHint: ParentHint | undefined;
  if (hint && leaf && SIMPLE_LEAF.test(leaf) && !RESERVED_LEAF.test(leaf)) {
    // The byte-identical ASCII prefix was validated by the full path, the suffix has no slash or
    // special components and both parts are ASCII. NFC is the identity and case folding is local.
    normalized = relative;
    parent = hint.parent;
    initial = parent + "/" + leaf.toLowerCase();
  } else {
    normalized = normalizeRelPath(relative);
    initial = knowledgePathKey(normalized);
    const slash = initial.lastIndexOf("/");
    parent = slash < 0 ? "" : initial.slice(0, slash);
    if (memo && relative === normalized && slash > 0 && slash < 255 && slash === relative.lastIndexOf("/")) {
      const raw = relative.slice(0, slash + 1);
      if (raw.endsWith("/") && ASCII_PARENT.test(raw)) nextHint = { raw, parent, bytes: 2 * raw.length };
    }
  }
  const value = Object.freeze({ normalized, initial, parent });
  const bytes = 2 * (relative.length + normalized.length + initial.length + parent.length);
  if (memo && memo.paths.size < MAX_ENTRIES) {
    const room = MAX_TEXT_BYTES - memo.textBytes - bytes;
    if (nextHint && nextHint.bytes <= room) memo.hint = nextHint;
    // parent is already charged with its descriptor; additionally charge the one retained raw prefix.
    if ((memo.hint?.bytes ?? 0) <= room) {
      memo.paths.set(relative, value);
      memo.textBytes += bytes;
    }
  }
  return value;
}
