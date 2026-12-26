import type { TaskDto } from "@huhu/contracts";
// Adapted from NextTodo apps/web/src/domain/rail.ts at 6d9f9316.
import type { DependencyEdge as Edge, DependencyIndex, TaskGraphNode } from "./dependency-index.js";
import { edgesAmong } from "./task-graph.js";

const ROW = 64;
const LANE = 24;
const laneX = (c: number) => 28 + c * LANE;

/** Where a row is down the rail: its top, the middle where its task sits, its bottom, and how far from
 * the middle a line runs straight, clear of the task's circle, before it bends to another lane. */
export interface RailRow {
  top: number;
  mid: number;
  bottom: number;
  clear: number;
}

const folderRow = (i: number): RailRow => ({ top: i * ROW, mid: i * ROW + 32, bottom: (i + 1) * ROW, clear: 12 });

/** A line bending from lane `x0` to `x1` between heights `y0` and `y1`. */
const bend = (x0: number, x1: number, y0: number, y1: number) =>
  `C${x0} ${y0 + (3 * (y1 - y0)) / 5} ${x1} ${y0 + (2 * (y1 - y0)) / 5} ${x1} ${y1}`;

/** Lanes like a subway map, each dependency running down one from its first task's row to the
 * second's, in at most `max` lanes; none when it can't be done. Dependencies may share a lane: those
 * of a task with several after it, branching off to each, and those into a task from tasks with one
 * after them, merging. Of sharing both ways, one, or neither, the layout with the fewest crossings
 * is taken, then the one with the fewest lanes. */
export function railLayout(
  list: readonly (TaskGraphNode & { readiness: TaskDto["readiness"] })[],
  dependencies: DependencyIndex,
  max: number,
  row = folderRow,
) {
  const index = new Map(list.map((t, i) => [t.id, i]));
  if (!list.length) return null;
  const edges = edgesAmong(dependencies, new Set(index.keys()));
  if (edges.some(([a, b]) => index.get(a)! >= index.get(b)!)) return null;
  const outs = new Map<string, number>();
  for (const [a] of edges) outs.set(a, (outs.get(a) ?? 0) + 1);
  const fanOut = ([a]: Edge) => outs.get(a)! > 1;
  // Crossings are counted only for layouts that fit: few lanes keep that cheap.
  const fits = [
    (e: Edge) => (fanOut(e) ? `from ${e[0]}` : `to ${e[1]}`),
    (e: Edge) => (fanOut(e) ? `from ${e[0]}` : e.join(">")),
    (e: Edge) => (fanOut(e) ? e.join(">") : `to ${e[1]}`),
    (e: Edge) => e.join(">"),
  ]
    .map((lineOf) => place(list, index, edges, lineOf, max))
    .filter((p) => p !== null)
    .map((p) => ({ ...p, crossings: crossings(p, edges, index) }));
  if (!fits.length) return null;
  const best = fits.reduce((x, y) =>
    y.crossings < x.crossings || (y.crossings === x.crossings && y.lanes < x.lanes) ? y : x,
  );

  const routes: RailRoute[] = edges.map(([a, b]) => ({
    key: `${a}>${b}`,
    start: index.get(a)!,
    end: index.get(b)!,
    fromX: laneX(best.col.get(a)!),
    laneX: laneX(best.lane([a, b])),
    toX: laneX(best.col.get(b)!),
    live: list[index.get(a)!]?.readiness === "ready",
  }));
  const { lanes, crossings: crossed, col } = best;
  // Placement/crossings depend only on the task graph. Reflow changes measured
  // y coordinates, never re-runs the four whole-graph lane candidates.
  let ordinary: RailPath[] | undefined;
  let windowDraw: ReturnType<typeof prepareWindowPaths> | undefined;
  return {
    lanes,
    crossings: crossed,
    gutter: 16 + lanes * LANE + 12,
    height: row(list.length - 1).bottom,
    routeCount: routes.length,
    get paths() {
      return (ordinary ??= drawFullPaths(routes, row));
    },
    drawRows(geometry: (index: number) => RailRow, mounted?: readonly number[]) {
      if (!mounted) return drawFullPaths(routes, geometry);
      windowDraw ??= prepareWindowPaths(routes, list.length);
      return windowDraw(geometry, mounted);
    },
    x: (t: TaskGraphNode) => laneX(col.get(t.id)!),
  };
}

interface RailRoute {
  key: string;
  start: number;
  end: number;
  fromX: number;
  laneX: number;
  toX: number;
  live: boolean;
}
interface RailPath {
  key: string;
  d: string;
  live: boolean;
}

/** The full small-list path syntax and ordering are the original rail,
 * including exact measured row centers, curves, and live color layering. */
function drawFullPaths(routes: readonly RailRoute[], row: (index: number) => RailRow): RailPath[] {
  return (
    routes
      .map(({ key, start, end, fromX: xu, laneX: xl, toX: xv, live }) => {
        const [u, v] = [row(start), row(end)];
        let d = `M${xu} ${u.mid}`;
        if (xl !== xu) d += ` L${xu} ${u.mid + u.clear} ${bend(xu, xl, u.mid + u.clear, u.bottom)}`;
        d += ` L${xl} ${v.top}`;
        if (xl !== xv) d += ` ${bend(xl, xv, v.top, v.mid - v.clear)}`;
        d += ` L${xv} ${v.mid}`;
        return { key, d, live };
      })
      // Over the others where they share a lane.
      .sort((p, q) => Number(p.live) - Number(q.live))
  );
}

type RowBend = { kind: "from" | "to"; fromX: number; toX: number; live: boolean };
type LaneRuns = { x: number; live: boolean; spans: [number, number][] };

/** Long rails have at most five lanes, but thousands of edges can share a
 * lane. Draw the equivalent union of same-color vertical spans and distinct
 * endpoint curves ONLY in mounted row intervals. A rank is a row's top, mid,
 * or bottom: top=2*i, mid=2*i+1, bottom=2*i+2 (the next row starts there).
 * It needs no physical height until the visible geometry is supplied.
 */
function prepareWindowPaths(routes: readonly RailRoute[], count: number) {
  const bendsByRow = new Map<number, Map<string, RowBend>>();
  const runs = new Map<string, LaneRuns>();
  const addBend = (index: number, bend: RowBend) => {
    const key = `${bend.kind}:${bend.fromX}:${bend.toX}:${Number(bend.live)}`;
    const at = bendsByRow.get(index) ?? new Map<string, RowBend>();
    at.set(key, bend);
    bendsByRow.set(index, at);
  };
  for (const route of routes) {
    const { start, end, fromX, laneX: xl, toX, live } = route;
    if (fromX !== xl) addBend(start, { kind: "from", fromX, toX: xl, live });
    if (xl !== toX) addBend(end, { kind: "to", fromX: xl, toX, live });
    const key = `${xl}:${Number(live)}`;
    const lane = runs.get(key) ?? { x: xl, live, spans: [] };
    lane.spans.push([start * 2 + (fromX === xl ? 1 : 2), end * 2 + (toX === xl ? 1 : 0)]);
    runs.set(key, lane);
  }
  const lanes = [...runs.values()].map(({ x, live, spans }) => ({ x, live, spans: join(spans) }));
  return (row: (index: number) => RailRow, mounted: readonly number[]): RailPath[] => {
    const indexes = [...new Set(mounted)].filter((index) => index >= 0 && index < count).sort((a, b) => a - b);
    const intervals: [number, number][] = [];
    for (const index of indexes) {
      const end = intervals.at(-1);
      if (end?.[1] === index) end[1] = index + 1;
      else intervals.push([index, index + 1]);
    }
    const paths: RailPath[] = [];
    const y = (rank: number) => {
      if (rank === count * 2) return row(count - 1).bottom;
      const r = row(Math.floor(rank / 2));
      return rank % 2 === 0 ? r.top : r.mid;
    };
    for (const [start, end] of intervals) {
      const lo = start * 2,
        hi = end * 2;
      for (const { x, live, spans } of lanes) {
        // Sorted disjoint spans: seek the first one intersecting the mounted
        // interval, rather than testing all dependencies on every scroll.
        let left = 0,
          right = spans.length;
        while (left < right) {
          const i = (left + right) >>> 1;
          if (spans[i]![1] <= lo) left = i + 1;
          else right = i;
        }
        for (let i = left; i < spans.length && spans[i]![0] < hi; i++) {
          const [a, b] = spans[i]!;
          const from = Math.max(a, lo),
            to = Math.min(b, hi);
          if (from < to)
            paths.push({
              key: `span:${x}:${Number(live)}:${from}:${to}`,
              d: `M${x} ${y(from)} L${x} ${y(to)}`,
              live,
            });
        }
      }
    }
    for (const index of indexes) {
      const bends = bendsByRow.get(index);
      if (!bends) continue;
      const r = row(index);
      for (const [key, { kind, fromX, toX, live }] of bends) {
        paths.push({
          key: `bend:${index}:${key}`,
          d:
            kind === "from"
              ? `M${fromX} ${r.mid} L${fromX} ${r.mid + r.clear} ${bend(fromX, toX, r.mid + r.clear, r.bottom)}`
              : `M${fromX} ${r.top} ${bend(fromX, toX, r.top, r.mid - r.clear)} L${toX} ${r.mid}`,
          live,
        });
      }
    }
    return paths.sort((p, q) => Number(p.live) - Number(q.live));
  };
}

type Placed = NonNullable<ReturnType<typeof place>>;

/** Puts each line (the dependencies `lineOf` gives one name) in a lane, row by row, and each task in
 * a lane that ends at it, or in a free one; none when that takes more than `max` lanes. A line from
 * a task goes on straight down from it; one that several tasks merge into runs beside them. */
function place(
  list: readonly TaskGraphNode[],
  index: Map<string, number>,
  edges: Edge[],
  lineOf: (e: Edge) => string,
  max: number,
) {
  const lines = new Map<string, { start: number; end: number; from: Set<string> }>();
  for (const e of edges) {
    const l = lines.get(lineOf(e)) ?? { start: Infinity, end: -Infinity, from: new Set() };
    lines.set(lineOf(e), {
      start: Math.min(l.start, index.get(e[0])!),
      end: Math.max(l.end, index.get(e[1])!),
      from: l.from.add(e[0]),
    });
  }
  const merges = (k: string) => lines.get(k)!.from.size > 1;
  const at = (row: (l: { start: number; end: number }) => number) => {
    const by = list.map((): string[] => []);
    for (const [k, l] of lines) by[row(l)]!.push(k);
    return by;
  };
  const [starting, ending] = [at((l) => l.start), at((l) => l.end)];

  const lane = new Map<string, number>();
  const col = new Map<string, number>();
  const taken: (string | null)[] = [];
  const free = (besides?: number) => {
    let i = 0;
    while (taken[i] || i === besides) i++;
    return i;
  };
  let lanes = 1;
  for (const [r, t] of list.entries()) {
    const ends = ending[r]!.map((k) => lane.get(k)!);
    const c = ends.length ? Math.min(...ends) : free();
    col.set(t.id, c);
    for (const i of ends) taken[i] = null;
    // The one ending soonest goes on straight down. Past the last lane allowed, the rest are not worth
    // placing: a task can have thousands after it.
    const ordered = starting[r]!.sort(
      (x, y) => Number(merges(x)) - Number(merges(y)) || lines.get(x)!.end - lines.get(y)!.end,
    );
    for (const [n, k] of ordered.entries()) {
      const i = n === 0 && !merges(k) && !taken[c] ? c : free(c);
      if (i >= max) return null;
      taken[i] = k;
      lane.set(k, i);
    }
    lanes = Math.max(lanes, taken.length, c + 1);
    if (lanes > max) return null;
  }
  return { lanes, col, lane: (e: Edge) => lane.get(lineOf(e))! };
}

/** How many times a bend between a task and its lane crosses another lane where that runs: below
 * the task for a line leaving it, above for one coming in. */
function crossings({ col, lane }: Placed, edges: Edge[], index: Map<string, number>) {
  // Where each lane runs, as heights.
  const runs = new Map<number, [top: number, bottom: number][]>();
  for (const e of edges) {
    const l = lane(e);
    const top = index.get(e[0])! * ROW + (col.get(e[0]) === l ? 32 : 64);
    const bottom = index.get(e[1])! * ROW + (col.get(e[1]) === l ? 32 : 0);
    if (!runs.has(l)) runs.set(l, []);
    runs.get(l)!.push([top, bottom]);
  }
  // Joined where they meet, in order down the lane.
  const spans = new Map([...runs].map(([l, r]) => [l, join(r)]));
  const bends = new Set<string>();
  for (const e of edges) {
    const l = lane(e);
    if (col.get(e[0]) !== l) bends.add(`${index.get(e[0])! * ROW + 44} ${col.get(e[0])} ${l}`);
    if (col.get(e[1]) !== l) bends.add(`${index.get(e[1])! * ROW} ${col.get(e[1])} ${l}`);
  }
  // Going down, with each lane's first span not yet passed.
  const next = new Map<number, number>();
  let n = 0;
  for (const [top, a, b] of [...bends]
    .map((k) => k.split(" ").map(Number) as [number, number, number])
    .sort((x, y) => x[0]! - y[0]!)) {
    for (let c = Math.min(a, b) + 1; c < Math.max(a, b); c++) {
      const s = spans.get(c) ?? [];
      let i = next.get(c) ?? 0;
      while (i < s.length && s[i]![1] <= top) i++;
      next.set(c, i);
      if (i < s.length && s[i]![0] < top + 20) n++;
    }
  }
  return n;
}

/** The heights `runs` cover, as spans in order and apart. */
function join(runs: [top: number, bottom: number][]) {
  const spans: [number, number][] = [];
  for (const [t, u] of runs.sort((x, y) => x[0]! - y[0]!)) {
    const last = spans.at(-1);
    if (last && t <= last[1]) last[1] = Math.max(last[1], u);
    else spans.push([t, u]);
  }
  return spans;
}

/** The rail with no lines and the tasks in one lane, for a list whose rail would take too many. */
export const plainRail = { gutter: 16 + LANE + 12, x: laneX(0) };
