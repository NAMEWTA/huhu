import {
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { HistoryRef } from "@huhu/contracts/git-history";
import { graphPaths, laneX, type GraphRow } from "./commit-graph-model.js";

const ink = (color: number) => `var(--lane-${color})`;

const Lanes = memo(function Lanes({ row }: { row: GraphRow }) {
  const width = laneX(Math.max(row.index, row.incoming.length - 1, row.outgoing.length - 1)) + 10;
  return (
    <svg width={width} height="100%" aria-hidden="true" data-graph-node={row.kind}>
      <svg width={width} height="100%" viewBox={`0 0 ${width} 56`} preserveAspectRatio="none">
        {graphPaths(row).map(({ d, color }) => (
          <path key={d} d={d} stroke={ink(color)} fill="none" strokeWidth={1.8} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <circle cx={laneX(row.index)} cy="50%" r={4.5} strokeWidth={2.6} fill="var(--panel)" stroke={ink(row.color)} />
    </svg>
  );
});

export const commitTime = (at: string) => at.slice(0, 16).replace("T", " ");

/** An actual owner-supplied Git status, not a synthetic commit or grant. */
export type CommitGraphWorktree = {
  unstaged: number | null;
  staged: number | null;
  onOpen(): void;
};

function moveGraphRowFocus(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const tr = event.currentTarget.closest("tr");
  const next =
    event.key === "ArrowDown" ? tr?.nextElementSibling : event.key === "ArrowUp" ? tr?.previousElementSibling : null;
  if (!next) return;
  event.preventDefault();
  next.querySelector("button")?.focus();
}

function WorktreeRow({ worktree }: { worktree: CommitGraphWorktree }) {
  const counts =
    worktree.unstaged === null || worktree.staged === null
      ? "正在读取工作区状态…"
      : "未暂存 " + worktree.unstaged + " · 暂存 " + worktree.staged;
  return (
    <tr data-testid="commit-graph-worktree-row" aria-rowindex={2}>
      <td>
        <span className="hu-graph-ref" data-kind="worktree">
          工作区
        </span>
      </td>
      <td className="hu-graph-lanes">
        <span className="hu-graph-worktree-marker" aria-hidden />
      </td>
      <td>
        <button
          type="button"
          aria-label={"打开工作区变更 " + counts}
          onKeyDown={moveGraphRowFocus}
          onClick={worktree.onOpen}
        >
          <span>工作区（未提交）</span>
        </button>
      </td>
      <td>{counts}</td>
      <td>—</td>
    </tr>
  );
}

interface TableProps {
  rows: readonly GraphRow[];
  worktree?: CommitGraphWorktree | undefined;
  refsByCommit: ReadonlyMap<string, readonly HistoryRef[]>;
  matches: ReadonlySet<string>;
  selected: string | undefined;
  select(commit: string): void;
  columnWidth: number | undefined;
  onWidthChange(width: number): void;
}

// All commit and worktree rows share a CSS block size. Preserve whole rows in
// DOM order so the lane geometry, sticky header and native table stay intact.
function useGraphWindow(
  table: RefObject<HTMLTableElement | null>,
  rows: readonly GraphRow[],
  selected: string | undefined,
  hasWorktree: boolean,
) {
  const [focused, setFocused] = useState<string>();
  const [size, setSize] = useState({ row: 56, heading: 44 });
  const windowed = rows.length > 32;
  const first = rows[0]?.commit.id;
  useLayoutEffect(() => {
    const head = table.current?.tHead;
    const row = table.current?.tBodies[0]?.rows[0];
    if (!windowed || !head || !row) return;
    const measure = () => {
      const height = Number.parseFloat(getComputedStyle(row).height);
      const heading = head.offsetHeight;
      if (height > 0 && heading > 0)
        setSize((old) => (old.row === height && old.heading === heading ? old : { row: height, heading }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(head);
    observer.observe(row);
    return () => observer.disconnect();
  }, [windowed, table, first, hasWorktree]);
  const virtual = useVirtualizer({
    count: windowed ? rows.length : 0,
    getScrollElement: () => table.current?.parentElement ?? null,
    estimateSize: () => size.row,
    paddingStart: size.heading + (hasWorktree ? size.row : 0),
    overscan: 3,
    enabled: windowed,
  });
  useLayoutEffect(() => {
    if (windowed) virtual.measure();
  }, [virtual, size.row, windowed]);
  const positions = useMemo(() => new Map(rows.map(({ commit }, index) => [commit.id, index])), [rows]);
  const selectedIndex = selected === undefined ? -1 : (positions.get(selected) ?? -1);
  const focusedIndex = focused === undefined ? -1 : (positions.get(focused) ?? -1);
  if (!windowed) return { indexes: rows.map((_, i) => i), setFocused };

  // First/last are the tab stops adjacent to the worktree and pagination.
  // A hidden master pane may have no viewport while a parent is being
  // selected. Keep its target and both keyboard neighbours mounted.
  const indexes = new Set(virtual.getVirtualItems().map((item) => item.index));
  for (const anchor of [0, rows.length - 1, selectedIndex, focusedIndex]) {
    if (anchor < 0) continue;
    for (let i = Math.max(anchor - 1, 0); i <= Math.min(anchor + 1, rows.length - 1); i++) indexes.add(i);
  }
  return { indexes: [...indexes].sort((a, b) => a - b), setFocused };
}

export function CommitGraphTable({
  rows,
  worktree,
  refsByCommit,
  matches,
  selected,
  select,
  columnWidth,
  onWidthChange,
}: TableProps) {
  const heading = useId();
  const table = useRef<HTMLTableElement>(null);
  const { indexes, setFocused } = useGraphWindow(table, rows, selected, !!worktree);
  const leading = worktree ? 2 : 1;
  const gesture = useRef<{ pointer: number; x: number; width: number } | null>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const list = table.current?.parentElement;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setCompact(entry.contentRect.width < 340);
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);
  const width = columnWidth ?? (compact ? 44 : 132);
  const lanes = useMemo(() => rows.reduce((max, row) => Math.max(max, row.index, row.outgoing.length - 1), 0), [rows]);
  function resize(next: number) {
    onWidthChange(Math.max(44, Math.min(220, Math.round(next))));
  }
  return (
    <table
      ref={table}
      aria-label="Git 提交历史"
      aria-rowcount={rows.length + leading}
      className="hu-graph-table"
      style={{ "--graph-width": `${width}px`, "--graph-lanes": `${laneX(lanes) + 10}px` } as CSSProperties}
    >
      <thead>
        <tr aria-rowindex={1}>
          <th scope="col">分支 / 标签</th>
          <th scope="col">
            <span>
              图谱
              <span
                className="hu-graph-resize"
                role="separator"
                tabIndex={0}
                aria-label="调整图谱列宽"
                aria-orientation="vertical"
                aria-valuemin={44}
                aria-valuemax={220}
                aria-valuenow={width}
                onPointerDown={(event) => {
                  if (gesture.current || event.button !== 0 || event.isPrimary === false) return;
                  event.currentTarget.focus({ preventScroll: true });
                  gesture.current = { pointer: event.pointerId, x: event.clientX, width };
                  event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerMove={(event) => {
                  if (gesture.current?.pointer === event.pointerId)
                    resize(gesture.current.width + event.clientX - gesture.current.x);
                }}
                onLostPointerCapture={(event) => {
                  if (gesture.current?.pointer === event.pointerId) gesture.current = null;
                }}
                onDoubleClick={() => resize(132)}
                onKeyDown={(event) => {
                  const step: Record<string, number> = {
                    ArrowLeft: width - 11,
                    ArrowRight: width + 11,
                    Home: 132,
                    End: 220,
                  };
                  const next = step[event.key];
                  if (next === undefined) return;
                  event.preventDefault();
                  resize(next);
                }}
              />
            </span>
          </th>
          <th scope="col">提交说明</th>
          <th scope="col">作者</th>
          <th scope="col">日期</th>
        </tr>
      </thead>
      <tbody>
        {worktree ? <WorktreeRow worktree={worktree} /> : null}
        {indexes.map((index, position) => {
          const row = rows[index]!;
          const gap = index - (indexes[position - 1] ?? -1) - 1;
          const { id, subject, author, at, parents } = row.commit;
          const description = `${heading}-meta-${id}`;
          const badges = refsByCommit.get(id) ?? [];
          const title = subject || "无提交说明";
          return (
            <tr
              key={id}
              aria-rowindex={index + leading + 1}
              style={gap ? { marginBlockStart: `calc(${gap} * var(--graph-row-size))` } : undefined}
              data-commit={id}
              data-selected={id === selected}
              data-matched={matches.has(id)}
            >
              <td id={description + "-refs"}>
                {row.kind === "head" ? (
                  <span className="hu-graph-ref" data-kind="head">
                    HEAD
                  </span>
                ) : null}
                {badges.map((item) => (
                  <span key={item.id} className="hu-graph-ref" data-kind={item.kind} title={item.id}>
                    {item.name}
                  </span>
                ))}
              </td>
              <td className="hu-graph-lanes">
                <Lanes row={row} />
              </td>
              <td>
                <button
                  type="button"
                  title={[title, id, author, commitTime(at), ...badges.map((item) => item.name)].join(" · ")}
                  aria-pressed={id === selected}
                  onFocus={() => setFocused(id)}
                  aria-describedby={`${description} ${description}-time ${description}-refs`}
                  onKeyDown={moveGraphRowFocus}
                  onClick={() => select(id)}
                >
                  <span>{title}</span>
                </button>
              </td>
              <td id={description}>
                <code>{id.slice(0, 7)}</code> · {parents.length > 1 ? "合并 · " : ""}
                {author}
              </td>
              <td id={description + "-time"}>
                <time dateTime={at}>{commitTime(at).slice(5)}</time>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
