/** Exact ordered edit hunks. Equal spans between hunks are intentionally implicit. */
export interface LineHunk {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
}

/** A true bidirectional, middle-split Myers traversal with bounded work and
 * linear auxiliary storage. No full trace of past frontiers is retained.
 * Worst-case time is O((N+M)D), not linear; null means no qualified result. */
const MAX_TEXT_TOKENS = 1_000_000;
const MAX_INDEXED_TOKENS = 1_000_000;
const MAX_WORK = 16_000_000;
const MAX_HUNKS = 50_000;
const MAX_FILTER_SMALL = 8_192;
const MAX_FILTER_TOTAL = 400_000;
const exhausted = Symbol("line-diff-work-exhausted");

type Budget = { remaining: number; hunks: number };
type Range = { a0: number; a1: number; b0: number; b1: number };
type MatchRun = { a: number; b: number; length: number };
type Task = { kind: "range"; range: Range } | { kind: "match"; match: MatchRun };
type Tokens = { length: number; value(index: number): string; original(index: number): number };

function spend(budget: Budget, amount = 1) {
  budget.remaining -= amount;
  if (budget.remaining < 0) throw exhausted;
}
const identity = (values: readonly string[], lo: number, hi: number): Tokens => ({
  length: hi - lo,
  value: (i) => values[lo + i]!,
  original: (i) => lo + i,
});
const selected = (tokens: Tokens, positions: readonly number[]): Tokens => ({
  length: positions.length,
  value: (i) => tokens.value(positions[i]!),
  original: (i) => tokens.original(positions[i]!),
});

/** Tokens absent from the opposite middle can never participate in an LCS.
 * Keep only eligible positions, preserving original indices and order.
 * Avoid building a large set on the common sparse large-input path. */
function filterImpossible(a: Tokens, b: Tokens, budget: Budget): [Tokens, Tokens] {
  if (Math.min(a.length, b.length) > MAX_FILTER_SMALL && a.length + b.length > MAX_FILTER_TOTAL) return [a, b];
  const reversed = a.length > b.length;
  const [small, large] = reversed ? [b, a] : [a, b];
  const keys = new Set<string>();
  const common = new Set<string>();
  spend(budget, small.length + large.length + small.length);
  for (let i = 0; i < small.length; i++) keys.add(small.value(i));
  const largePositions: number[] = [];
  for (let i = 0; i < large.length; i++) {
    const key = large.value(i);
    if (keys.has(key)) {
      if (largePositions.length >= MAX_INDEXED_TOKENS) throw exhausted;
      largePositions.push(i);
      common.add(key);
    }
  }
  const smallPositions: number[] = [];
  for (let i = 0; i < small.length; i++) if (common.has(small.value(i))) smallPositions.push(i);
  const s = smallPositions.length === small.length ? small : selected(small, smallPositions);
  const l = largePositions.length === large.length ? large : selected(large, largePositions);
  return reversed ? [l, s] : [s, l];
}

/** Very thin old-admitted inputs need not allocate a huge frontier. The
 * short prefix DP has at most eight columns, stores only improving chains
 * of matching pairs, and uses O(short²) storage independent of long size.
 * This is an exact thin-case optimization, not a fallback full LCS table. */
function thinMatches(a: Tokens, b: Tokens, budget: Budget, emit: (a: number, b: number) => void) {
  const reversed = a.length > b.length;
  const [small, large] = reversed ? [b, a] : [a, b];
  type Chain = { count: number; small: number; large: number; previous: Chain | null };
  const best: (Chain | null)[] = Array(small.length + 1).fill(null);
  spend(budget, small.length * large.length);
  for (let j = 0; j < large.length; j++) {
    let diag: Chain | null = null;
    const token = large.value(j);
    for (let i = 1; i <= small.length; i++) {
      const old = best[i]!;
      const left = best[i - 1]!;
      const previous = (old?.count ?? 0) >= (left?.count ?? 0) ? old : left;
      const count = (diag?.count ?? 0) + 1;
      best[i] =
        token === small.value(i - 1) && count > (previous?.count ?? 0)
          ? { count, small: i - 1, large: j, previous: diag }
          : previous;
      diag = old;
    }
    // No better chain can exist after every short token already matched.
    if (best[small.length]?.count === small.length) break;
  }
  const ordered: Chain[] = [];
  for (let node = best[small.length]; node; node = node.previous) ordered.push(node);
  for (let i = ordered.length - 1; i >= 0; i--) {
    const match = ordered[i]!;
    if (reversed) emit(match.large, match.small);
    else emit(match.small, match.large);
  }
}

function diagMin(d: number, m: number) {
  return Math.max(-d, d - 2 * m);
}
function diagMax(d: number, n: number) {
  return Math.min(d, 2 * n - d);
}

/** Middle point where a shortest forward path and reverse path overlap.
 * The two reused frontiers contain maximum x for each eligible diagonal.
 * Diagonals outside the grid are not visited, important for thin inputs. */
function middle(
  a: Tokens,
  b: Tokens,
  range: Range,
  forward: Int32Array,
  reverse: Int32Array,
  budget: Budget,
): { a: number; b: number } | null {
  const n = range.a1 - range.a0;
  const m = range.b1 - range.b0;
  const half = Math.ceil((n + m) / 2);
  const offset = half + 1;
  const length = 2 * half + 3;
  spend(budget, 2 * length);
  forward.fill(-1, 0, length);
  reverse.fill(-1, 0, length);
  const delta = n - m;
  const odd = Math.abs(delta) % 2 === 1;

  function advance(front: Int32Array, d: number, k: number, backwards: boolean) {
    spend(budget);
    const i = offset + k;
    let x = -1;
    if (d === 0) x = 0;
    else {
      const min = diagMin(d - 1, m);
      const max = diagMax(d - 1, n);
      // Drop predecessor steps that would leave the actual grid.
      const down = k + 1 <= max && k + 1 >= min ? front[i + 1]! : -1;
      const left = k - 1 <= max && k - 1 >= min ? front[i - 1]! : -1;
      const right = left < 0 ? -1 : left + 1;
      const valid = (v: number) => v >= 0 && v <= n && v - k >= 0 && v - k <= m;
      if (valid(down)) x = down;
      if (valid(right) && right > x) x = right;
    }
    if (x < 0) {
      front[i] = -1;
      return -1;
    }
    let y = x - k;
    while (x < n && y < m) {
      spend(budget);
      const av = a.value(backwards ? range.a1 - x - 1 : range.a0 + x);
      const bv = b.value(backwards ? range.b1 - y - 1 : range.b0 + y);
      if (av !== bv) break;
      x++;
      y++;
    }
    front[i] = x;
    return x;
  }

  for (let d = 0; d <= half; d++) {
    const low = diagMin(d, m),
      high = diagMax(d, n);
    for (let k = low; k <= high; k += 2) {
      const x = advance(forward, d, k, false);
      if (x < 0 || !odd || d === 0) continue;
      const rk = delta - k;
      if (rk < diagMin(d - 1, m) || rk > diagMax(d - 1, n)) continue;
      const rx = reverse[offset + rk]!;
      if (rx >= 0 && x + rx >= n) return { a: range.a0 + x, b: range.b0 + x - k };
    }
    for (let k = low; k <= high; k += 2) {
      const x = advance(reverse, d, k, true);
      if (x < 0 || odd) continue;
      const fk = delta - k;
      if (fk < low || fk > high) continue;
      const fx = forward[offset + fk]!;
      if (fx >= 0 && fx + x >= n) return { a: range.a0 + fx, b: range.b0 + fx - fk };
    }
  }
  return null;
}

/** Split conservatively without allocating all matches before checking the
 * bound. The delimiter is kept verbatim, including CRLF and missing final LF. */
export function boundedLineTokens(value: string): string[] | null {
  const lines: string[] = [];
  let start = 0;
  while (start < value.length) {
    if (lines.length >= MAX_TEXT_TOKENS) return null;
    const lf = value.indexOf("\n", start);
    const end = lf < 0 ? value.length : lf + 1;
    lines.push(value.slice(start, end));
    start = end;
  }
  return lines;
}

export function linearMyersHunks(a: readonly string[], b: readonly string[]): LineHunk[] | null {
  if (a.length > MAX_TEXT_TOKENS || b.length > MAX_TEXT_TOKENS) return null;
  const budget: Budget = { remaining: MAX_WORK, hunks: MAX_HUNKS };
  try {
    let start = 0,
      endA = a.length,
      endB = b.length;
    while (start < endA && start < endB) {
      spend(budget);
      if (a[start] !== b[start]) break;
      start++;
    }
    while (endA > start && endB > start) {
      spend(budget);
      if (a[endA - 1] !== b[endB - 1]) break;
      endA--;
      endB--;
    }
    if (endA === start && endB === start) return [];
    if (endA === start || endB === start) return [{ a0: start, a1: endA, b0: start, b1: endB }];

    let A = identity(a, start, endA),
      B = identity(b, start, endB);
    const out: LineHunk[] = [];
    let nextA = start,
      nextB = start;
    const gap = (a1: number, b1: number) => {
      if (a1 < nextA || b1 < nextB) throw exhausted;
      if (a1 !== nextA || b1 !== nextB) {
        if (--budget.hunks < 0) throw exhausted;
        out.push({ a0: nextA, a1, b0: nextB, b1 });
      }
    };
    const emit = (ai: number, bi: number) => {
      spend(budget);
      const ao = A.original(ai),
        bo = B.original(bi);
      if (a[ao] !== b[bo]) throw exhausted;
      gap(ao, bo);
      nextA = ao + 1;
      nextB = bo + 1;
    };

    // One-token and exceptionally thin middles do not need a large indexed
    // frontier. Preserve the formerly admitted very long one-sided edits.
    const min = Math.min(A.length, B.length),
      max = Math.max(A.length, B.length);
    if (min === 1 || (min <= 8 && max > 100_000 && min * max <= 4_000_000)) {
      thinMatches(A, B, budget, emit);
      gap(endA, endB);
      return out;
    }
    if (A.length + B.length > MAX_INDEXED_TOKENS && min > MAX_FILTER_SMALL) return null;
    [A, B] = filterImpossible(A, B, budget);
    if (A.length === 0 || B.length === 0) {
      gap(endA, endB);
      return out;
    }
    if (A.length + B.length > MAX_INDEXED_TOKENS) return null;
    const length = 2 * Math.ceil((A.length + B.length) / 2) + 3;
    const forward = new Int32Array(length),
      reverse = new Int32Array(length);
    const stack: Task[] = [{ kind: "range", range: { a0: 0, a1: A.length, b0: 0, b1: B.length } }];
    const run = ({ a, b, length }: MatchRun) => {
      for (let i = 0; i < length; i++) emit(a + i, b + i);
    };

    while (stack.length) {
      spend(budget);
      const task = stack.pop()!;
      if (task.kind === "match") {
        run(task.match);
        continue;
      }
      let { a0, a1, b0, b1 } = task.range;
      while (a0 < a1 && b0 < b1) {
        spend(budget);
        if (A.value(a0) !== B.value(b0)) break;
        emit(a0++, b0++);
      }
      const ae = a1,
        be = b1;
      while (a0 < a1 && b0 < b1) {
        spend(budget);
        if (A.value(a1 - 1) !== B.value(b1 - 1)) break;
        a1--;
        b1--;
      }
      if (a1 < ae) stack.push({ kind: "match", match: { a: a1, b: b1, length: ae - a1 } });
      if (a0 === a1 || b0 === b1) continue;

      if (a1 - a0 === 1) {
        for (let j = b0; j < b1; j++) {
          spend(budget);
          if (A.value(a0) === B.value(j)) {
            emit(a0, j);
            break;
          }
        }
        continue;
      }
      if (b1 - b0 === 1) {
        for (let i = a0; i < a1; i++) {
          spend(budget);
          if (A.value(i) === B.value(b0)) {
            emit(i, b0);
            break;
          }
        }
        continue;
      }
      const range = { a0, a1, b0, b1 };
      const split = middle(A, B, range, forward, reverse, budget);
      if (!split || split.a < a0 || split.a > a1 || split.b < b0 || split.b > b1) return null;
      if ((split.a === a0 && split.b === b0) || (split.a === a1 && split.b === b1)) {
        // No-progress is legal only for a completely disjoint rectangle.
        // Otherwise fail closed rather than manufacture an edit script.
        const keys = new Set<string>();
        spend(budget, a1 - a0 + b1 - b0);
        for (let i = a0; i < a1; i++) keys.add(A.value(i));
        for (let j = b0; j < b1; j++) if (keys.has(B.value(j))) return null;
        continue;
      }
      // Right is visited after left; trailing equal runs are below both.
      stack.push({ kind: "range", range: { a0: split.a, a1, b0: split.b, b1 } });
      stack.push({ kind: "range", range: { a0, a1: split.a, b0, b1: split.b } });
    }
    gap(endA, endB);
    return out;
  } catch (error) {
    if (error === exhausted) return null;
    throw error;
  }
}
