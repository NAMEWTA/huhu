import * as React from "react";
import { MOTION_TOKENS, springEasing, useMotionPolicy } from "./motion.js";

interface CollapsibleRowProps extends React.HTMLAttributes<HTMLElement> {
  as?: "div" | "li";
  collapsing?: boolean;
  onCollapsed?(): void;
}

type Collapse = {
  row: HTMLElement;
  done(): void;
  animation?: Animation;
  reflow?: Animation[];
};

const pendingCollapses = new WeakMap<HTMLElement, Set<Collapse>>();
const rowShifts = new WeakMap<HTMLElement, Animation>();

function playCollapses(parent: HTMLElement, requests: Set<Collapse>) {
  const leaving = new Map(Array.from(requests, (request) => [request.row, request]));
  const rows = Array.from(parent.children).filter((node): node is HTMLElement => node instanceof HTMLElement);
  const first = rows.findIndex((row) => leaving.has(row));
  if (first < 0) return;
  const before = rows
    .slice(first)
    .filter((row) => !row.hasAttribute("data-collapse-detached"))
    .map((row) => ({
      row,
      box: row.getBoundingClientRect(),
    }));

  // Commit the final layout together, so multiple receipts in one render never
  // restart a sibling's movement or leave temporary gaps between exiting rows.
  for (const { row, box } of before) {
    rowShifts.get(row)?.cancel();
    if (!leaving.has(row)) continue;
    row.style.setProperty("--hu-collapse-width", `${box.width}px`);
    row.style.setProperty("--hu-collapse-height", `${box.height}px`);
    row.setAttribute("data-collapse-detached", "");
  }
  const after = before.map(({ row, box }) => ({ row, box, end: row.getBoundingClientRect() }));
  const viewportHeight = parent.ownerDocument.defaultView?.innerHeight ?? 0;
  const reflow: Animation[] = [];
  for (const { row, box, end } of after) {
    const translate = `${box.left - end.left}px ${box.top - end.top}px`;
    const request = leaving.get(row);
    if (request) {
      const animation = row.animate(
        [
          { translate, scale: "1 1", opacity: 1 },
          { translate, scale: "1 0", opacity: 0 },
        ],
        { duration: MOTION_TOKENS.exit, easing: MOTION_TOKENS.easeExit, fill: "forwards" },
      );
      request.animation = animation;
      request.reflow = reflow;
      void animation.finished.then(request.done, () => undefined);
    } else if (
      translate !== "0px 0px" &&
      Math.max(box.bottom, end.bottom) > 0 &&
      Math.min(box.top, end.top) < viewportHeight &&
      typeof row.animate === "function"
    ) {
      const animation = row.animate([{ translate }, { translate: "0px 0px" }], {
        duration: MOTION_TOKENS.exit,
        easing: springEasing("smooth"),
      });
      reflow.push(animation);
      rowShifts.set(row, animation);
      void animation.finished
        .catch(() => undefined)
        .then(() => {
          if (rowShifts.get(row) === animation) rowShifts.delete(row);
        });
    }
  }
}

function scheduleCollapse(parent: HTMLElement, request: Collapse) {
  const pending = pendingCollapses.get(parent) ?? new Set<Collapse>();
  if (!pendingCollapses.has(parent)) {
    pendingCollapses.set(parent, pending);
    queueMicrotask(() => {
      pendingCollapses.delete(parent);
      playCollapses(parent, pending);
    });
  }
  pending.add(request);
  return () => {
    pending.delete(request);
    request.animation?.cancel();
    for (const animation of request.reflow ?? []) animation.cancel();
    request.row.removeAttribute("data-collapse-detached");
    request.row.style.removeProperty("--hu-collapse-width");
    request.row.style.removeProperty("--hu-collapse-height");
  };
}

/** Collapse a row after its owner accepts a removal receipt. The owner releases it in onCollapsed. */
export function CollapsibleRow({
  as: Tag = "div",
  collapsing = false,
  onCollapsed,
  className = "",
  inert,
  ...rest
}: CollapsibleRowProps) {
  const { reduced } = useMotionPolicy();
  const rowRef = React.useRef<HTMLElement | null>(null);
  const collapsed = React.useRef(false);
  const onCollapsedRef = React.useRef(onCollapsed);
  React.useLayoutEffect(() => {
    onCollapsedRef.current = onCollapsed;
  });

  React.useLayoutEffect(() => {
    const row = rowRef.current;
    if (!collapsing) {
      collapsed.current = false;
      row?.removeAttribute("data-collapse-finished");
      return;
    }
    if (collapsed.current) return;
    let live = true;
    const done = () => {
      if (!live || collapsed.current) return;
      collapsed.current = true;
      row?.setAttribute("data-collapse-finished", "");
      onCollapsedRef.current?.();
    };
    if (!row?.parentElement || reduced || typeof row.animate !== "function") {
      done();
      return;
    }
    const cancel = scheduleCollapse(row.parentElement, { row, done });
    return () => {
      live = false;
      cancel();
    };
  }, [collapsing, reduced]);

  return (
    <Tag
      {...rest}
      ref={(element: HTMLElement | null) => {
        rowRef.current = element;
      }}
      className={`hu-collapsible-row ${className}`.trim()}
      data-collapsing={collapsing ? "" : undefined}
      inert={inert || collapsing || undefined}
    />
  );
}
