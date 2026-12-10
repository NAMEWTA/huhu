import type { TaskDto } from "@huhu/contracts";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { t } from "./i18n.js";
import { TaskRow, type RowContext } from "./TaskRows.js";

const ESTIMATED_ROW_HEIGHT = 58;
const ROW_CONTROLS = 'button:not(:disabled):not([tabindex="-1"]), input:not(:disabled), a[href]';

export function NextTaskWindow({ tasks, ctx, fresh, collapsed }: { tasks: readonly TaskDto[]; ctx: RowContext; fresh: ReadonlySet<string>; collapsed: boolean }) {
  const list = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const pendingFocus = useRef<{ id: string; direction: -1 | 0 | 1 } | null>(null);
  const tabDirection = useRef<-1 | 0 | 1>(0);
  const indexes = useMemo(() => new Map(tasks.map((task, index) => [task.id, index])), [tasks]);
  const getScrollElement = useCallback(() => list.current?.closest<HTMLElement>(".tasks-scroll") ?? null, []);
  const virtual = useVirtualizer({
    count: tasks.length,
    enabled: !collapsed,
    getScrollElement,
    getItemKey: (index) => tasks[index]!.id,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    scrollMargin,
    overscan: 12,
    rangeExtractor(range) {
      const items = new Set(defaultRangeExtractor(range));
      for (const id of [focused, ctx.selectedId, ...ctx.removing]) {
        const index = id === null ? undefined : indexes.get(id);
        if (index !== undefined) items.add(index);
      }
      return [...items].sort((a, b) => a - b);
    },
  });

  useLayoutEffect(() => {
    const element = list.current;
    const scroller = getScrollElement();
    if (!element || !scroller || collapsed) return;
    const read = () => {
      if (scroller.clientHeight > 0) setScrollMargin(element.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop);
    };
    read();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(read);
    observer.observe(scroller);
    for (const child of scroller.children) observer.observe(child);
    return () => observer.disconnect();
  }, [collapsed, getScrollElement]);

  const visible = new Map(virtual.getVirtualItems().map((item) => [item.index, item]));
  useLayoutEffect(() => {
    const request = pendingFocus.current;
    if (!request) return;
    const index = indexes.get(request.id);
    if (index === undefined) {
      pendingFocus.current = null;
      return;
    }
    if (!visible.has(index)) return;
    const row = list.current?.querySelector(`[data-index="${index}"]`);
    if (!row) return;
    const controls = [...row.querySelectorAll<HTMLElement>(ROW_CONTROLS)];
    const target = request.direction === -1 ? controls.at(-1) : request.direction === 1 ? controls[0] : row.querySelector<HTMLElement>('[data-testid="task-open"]');
    pendingFocus.current = null;
    target?.focus({ preventScroll: true });
  });

  return (
    <div
      ref={list}
      className="tasks-next-window"
      style={{ blockSize: virtual.getTotalSize() }}
      role="list"
      data-testid="task-next-window"
      onKeyDownCapture={(event) => {
        if (event.key === "Tab") tabDirection.current = event.shiftKey ? -1 : 1;
      }}
      onKeyUpCapture={(event) => {
        if (event.key === "Tab") tabDirection.current = 0;
      }}
      onPointerDownCapture={() => {
        tabDirection.current = 0;
      }}
      onFocusCapture={(event) => {
        const target = event.target.closest<HTMLElement>("[data-window-task]");
        if (!target) return;
        const id = target.dataset["windowTask"];
        const index = id === undefined ? undefined : indexes.get(id);
        if (id === undefined || index === undefined) return;
        setFocused(id);
        if (target.hasAttribute("data-index")) return;
        pendingFocus.current = { id, direction: tabDirection.current };
        tabDirection.current = 0;
        virtual.scrollToIndex(index, { align: "auto" });
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);
      }}
    >
      {!collapsed
        ? tasks.map((task, index) => {
            const item = visible.get(index);
            const position = (item?.start ?? virtual.getOffsetForIndex(index, "start")?.[0] ?? scrollMargin + index * ESTIMATED_ROW_HEIGHT) - scrollMargin;
            return (
              <div
                key={task.id}
                className={item ? "tasks-next-window-row" : "tasks-next-window-heading"}
                style={{ insetBlockStart: position }}
                data-window-task={task.id}
                data-index={item ? index : undefined}
                ref={item ? virtual.measureElement : undefined}
                role="listitem"
                aria-posinset={index + 1}
                aria-setsize={tasks.length}
              >
                {item ? (
                  <TaskRow task={task} ctx={ctx} showChain fresh={fresh.has(task.id)} />
                ) : (
                  <button type="button" data-testid="task-open" data-task-id={task.id} aria-label={t.openTask(task.title)} title={task.title} onClick={() => ctx.onOpen(task)}>
                    {task.title}
                  </button>
                )}
              </div>
            );
          })
        : null}
    </div>
  );
}
