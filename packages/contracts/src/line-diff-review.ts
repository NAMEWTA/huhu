import { boundedLineTokens, linearMyersHunks, type LineHunk } from "./line-diff.js";

/** Read-only compare DTO: original display tokens are never replaced by their
 * matching keys. In whitespace-ignore mode only matching is normalized. */
export interface ReviewLineComparison {
  before: readonly string[];
  after: readonly string[];
  hunks: readonly LineHunk[];
}

export function compareReviewText(
  before: string,
  after: string,
  { ignoreWhitespace, maxEditLength }: { ignoreWhitespace: boolean; maxEditLength: number },
): ReviewLineComparison | undefined {
  if (!Number.isSafeInteger(maxEditLength) || maxEditLength < 0) return undefined;
  const a = boundedLineTokens(before);
  const b = boundedLineTokens(after);
  if (!a || !b) return undefined;
  const keys = (tokens: string[]) => (ignoreWhitespace ? tokens.map((t) => t.trim()) : tokens);
  const hunks = linearMyersHunks(keys(a), keys(b));
  if (!hunks) return undefined;
  let edits = 0;
  for (const hunk of hunks) {
    edits += hunk.a1 - hunk.a0 + hunk.b1 - hunk.b0;
    if (edits > maxEditLength) return undefined;
  }
  return { before: a, after: b, hunks };
}
