import { ChevronLeft } from "lucide-react";
import * as React from "react";
import { useCrossfadePaneActive } from "./CrossfadeSwitch.js";
import { MOTION_TOKENS, springEasing, useHorizontalSwipe, useMotionPolicy } from "./motion.js";

/** split: master and detail side by side. stack: one at a time, the detail is pushed over the master. */
export type MasterDetailLayout = "split" | "stack";

export interface MasterDetailPaneProps {
  /** At or above this width the pane is split. By default, it measures its own box. */
  breakpoint: number;
  /** Selector for the ancestor that also owns the surrounding CSS container queries. */
  containerSelector?: string;
  /** A detail is requested. In split the detail is always visible and this only matters once the pane narrows. */
  open: boolean;
  master: React.ReactNode;
  /** An optional resize track between the two columns, only present in split layout. */
  separator?: React.ReactNode;
  /** Rendered in both layouts. The owner shows its own empty state in split when nothing is selected. */
  detail: React.ReactNode;
  /** Back button, Esc inside the detail and any other "leave the detail" request in stack. */
  onBack(): void;
  /** Name of the view the back button returns to; the visible and accessible label is "返回" + this. */
  backLabel: string;
  backAction?: "corner";
  /**
   * Called when the row that opened the detail no longer exists or can no longer take focus.
   * Return the element that should receive focus (an adjacent row, the "new" button). Without an answer
   * the first focusable element of the master receives it; focus never falls to the body.
   */
  resolveReturnFocus?(trigger: HTMLElement | null): HTMLElement | null | undefined;
  onLayoutChange?(layout: MasterDetailLayout): void;
  /** CSS width of the master column in split, for example "292px". */
  masterWidth?: string;
  className?: string;
  masterClassName?: string;
  detailClassName?: string;
  testId?: string;
}

type Moving = { direction: "opening" | "closing"; token: number } | null;

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
/** How far the master slides left (percent of its width) while the detail covers it. */
const SHIFT = 7;
const round = (value: number) => Math.round(value * 1e4) / 1e4;

const isUnfocused = (active: Element | null, detail: HTMLElement) =>
  !active || active === document.body || active === document.documentElement || detail.contains(active);
const usable = (element: Element | null | undefined): element is HTMLElement =>
  element instanceof HTMLElement &&
  element.isConnected &&
  !element.closest("[inert]") &&
  !element.hasAttribute("disabled");

function focusDetail(detail: HTMLElement) {
  const target = detail.querySelector<HTMLElement>("[data-detail-focus]") ?? detail;
  target.focus({ preventScroll: true });
}

/** Reads how far (0 = in place, 1 = fully off to the right) the detail currently is from its computed transform. */
function readOffset(element: HTMLElement, fallback: number) {
  const transform = getComputedStyle(element).transform;
  const match = /^matrix\(([^)]+)\)$/.exec(transform);
  const width = element.getBoundingClientRect().width;
  if (!match || width <= 0) return fallback;
  const tx = Number(match[1]?.split(",")[4]);
  return Number.isFinite(tx) ? Math.min(1, Math.max(0, tx / width)) : fallback;
}

const detailFrame = (offset: number) => ({ transform: `translateX(${round(offset * 100)}%)` });
const masterFrame = (offset: number) => ({ transform: `translateX(${round(-SHIFT * (1 - offset)) || 0}%)` });

/**
 * Master list and detail reader that follow the width of their own box.
 * Split keeps both visible. Stack pushes the detail in from the right edge while the master slides 7% away and
 * dims, and plays the same motion backwards on return. The master node is never remounted, so its scroll position
 * and its trigger row survive the round trip. The layer that is out of view is inert and aria-hidden at once.
 */
export function MasterDetailPane({
  breakpoint,
  containerSelector,
  open,
  master,
  separator,
  detail,
  onBack,
  backLabel,
  backAction,
  resolveReturnFocus,
  onLayoutChange,
  masterWidth,
  className = "",
  masterClassName = "",
  detailClassName = "",
  testId,
}: MasterDetailPaneProps) {
  const { reduced } = useMotionPolicy();
  const paneActive = useCrossfadePaneActive();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const masterRef = React.useRef<HTMLDivElement>(null);
  const detailRef = React.useRef<HTMLDivElement>(null);
  const [layout, setLayout] = React.useState<MasterDetailLayout>("split");
  const [trackedOpen, setTrackedOpen] = React.useState(open);
  const [moving, setMoving] = React.useState<Moving>(null);
  const held = React.useRef<React.ReactNode>(null);
  const animations = React.useRef<Animation[]>([]);
  const dragged = React.useRef<number | null>(null);
  const trigger = React.useRef<HTMLElement | null>(null);
  const settled = React.useRef(open);
  const layoutRef = React.useRef<MasterDetailLayout>("split");
  /** Which layer held focus when the layout flipped; the layout effect hands it to the layer that is still reachable. */
  const handoff = React.useRef<"master" | "detail" | null>(null);
  const latest = React.useRef({ onLayoutChange, resolveReturnFocus, breakpoint, reduced });
  React.useLayoutEffect(() => {
    latest.current = { onLayoutChange, resolveReturnFocus, breakpoint, reduced };
  });

  const stack = layout === "stack";
  // A change of intent is derived while rendering so the first painted frame already has the old detail to leave with.
  if (trackedOpen !== open) {
    setTrackedOpen(open);
    setMoving(stack && !reduced ? { direction: open ? "opening" : "closing", token: (moving?.token ?? 0) + 1 } : null);
  }
  if (open) held.current = detail;
  const motion = stack ? moving : null;

  // A hidden or not yet laid out container (width 0) keeps the last answer.
  React.useLayoutEffect(() => {
    const pane = rootRef.current;
    if (!pane) return;
    const container = (containerSelector && pane.closest(containerSelector)) || pane;
    const apply = (width: number) => {
      if (!(width > 0)) return;
      const next: MasterDetailLayout = width >= latest.current.breakpoint ? "split" : "stack";
      if (layoutRef.current === next) return;
      layoutRef.current = next;
      const active = document.activeElement;
      const detailElement = detailRef.current;
      const masterElement = masterRef.current;
      handoff.current =
        active && detailElement?.contains(active)
          ? "detail"
          : active && masterElement?.contains(active)
            ? "master"
            : null;
      setLayout(next);
      latest.current.onLayoutChange?.(next);
    };
    apply(container.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) apply(entry.contentRect.width);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [breakpoint, containerSelector]);

  const cancelAnimations = () => {
    rootRef.current?.removeAttribute("data-settling");
    for (const animation of animations.current) animation.cancel();
    animations.current = [];
  };

  const clearDrag = () => {
    dragged.current = null;
    detailRef.current?.style.removeProperty("transform");
    masterRef.current?.style.removeProperty("transform");
    rootRef.current?.style.removeProperty("--hu-master-shade");
    rootRef.current?.removeAttribute("data-dragging");
  };

  const focusReturn = () => {
    const detailElement = detailRef.current;
    const masterElement = masterRef.current;
    if (!detailElement || !masterElement || !isUnfocused(document.activeElement, detailElement)) return;
    const original = trigger.current;
    const target =
      usable(original) && masterElement.contains(original)
        ? original
        : (latest.current.resolveReturnFocus?.(original) ?? null);
    const fallback = usable(target)
      ? target
      : Array.from(masterElement.querySelectorAll<HTMLElement>(FOCUSABLE)).find(usable);
    fallback?.focus({ preventScroll: true });
  };

  // Crossing the breakpoint lands in the final state of the new layout at once, and focus never goes down with the
  // layer that disappears: the narrowing list row moves to the detail, the back button that goes away moves to the
  // detail's focus target (or the row that opened it).
  React.useLayoutEffect(() => {
    cancelAnimations();
    clearDrag();
    setMoving(null);
    const from = handoff.current;
    handoff.current = null;
    const detailElement = detailRef.current;
    if (!from || !detailElement) return;
    const active = detailElement.ownerDocument.activeElement;
    const lostDetailFocus = from === "detail" && !detailElement.contains(active) && isUnfocused(active, detailElement);
    if (open && ((layout === "stack" && from === "master") || lostDetailFocus)) focusDetail(detailElement);
    else if (!open && from === "detail" && (layout === "stack" || lostDetailFocus)) focusReturn();
  }, [layout]);

  // Intent changes: move focus to the right layer and play the push/back motion from wherever the last one stopped.
  React.useLayoutEffect(() => {
    if (!motion && settled.current === open) return;
    const detailElement = detailRef.current;
    const masterElement = masterRef.current;
    const wasOpen = settled.current;
    settled.current = open;
    if (!stack || !detailElement || !masterElement || wasOpen === open) return;

    const start =
      dragged.current ?? (animations.current.length > 0 ? readOffset(detailElement, open ? 1 : 0) : open ? 1 : 0);
    cancelAnimations();
    clearDrag();
    const end = open ? 0 : 1;
    const distance = Math.abs(start - end);
    let finished = true;
    if (
      !latest.current.reduced &&
      distance > 0 &&
      typeof detailElement.animate === "function" &&
      typeof masterElement.animate === "function"
    ) {
      const options = {
        duration: Math.max(1, Math.round(MOTION_TOKENS.move * distance)),
        easing: springEasing("smooth"),
      };
      animations.current = [
        detailElement.animate([detailFrame(start), detailFrame(end)], options),
        masterElement.animate([masterFrame(start), masterFrame(end)], options),
      ];
      finished = false;
    }
    const token = moving?.token;
    let live = true;
    const running = animations.current;
    // While the push plays, focus moves once it has started on screen. Focusing inside the input task would force a
    // style recalculation of both layers (the master turning inert, the detail turning visible) ahead of the frame
    // that has to compute the same styles anyway, and make the press itself a long task on large lists.
    if (open && !finished) {
      const focusBeforePush = detailElement.ownerDocument.activeElement;
      void Promise.all(running.map((animation) => animation.ready)).then(
        () => {
          if (!live || !settled.current) return;
          const active = detailElement.ownerDocument.activeElement;
          if (!detailElement.contains(active) && (active === focusBeforePush || isUnfocused(active, detailElement)))
            focusDetail(detailElement);
        },
        () => undefined,
      );
    } else if (open) focusDetail(detailElement);
    else focusReturn();
    if (finished) {
      setMoving(null);
      return;
    }
    void Promise.allSettled(running.map((animation) => animation.finished)).then(() => {
      // Finished animations have no fill. The next gesture can start at rest without measuring the DOM.
      if (animations.current === running) animations.current = [];
      if (live) setMoving((current) => (current?.token === token ? null : current));
    });
    return () => {
      live = false;
    };
  }, [open, motion?.token]);

  // A preference change in flight must not leave the push half-way.
  React.useLayoutEffect(() => {
    if (!reduced) return;
    for (const animation of animations.current) animation.finish();
    clearDrag();
    setMoving(null);
  }, [reduced]);

  React.useLayoutEffect(() => () => cancelAnimations(), []);

  const remember = (event: React.SyntheticEvent) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>(FOCUSABLE) : null;
    if (target && masterRef.current?.contains(target)) trigger.current = target;
  };

  const onDetailKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== "Escape" || !stack || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.target instanceof Element && event.target.closest("dialog, [role='dialog']")) return;
    event.preventDefault();
    onBack();
  };

  React.useLayoutEffect(() => {
    if (!paneActive || !stack || !open) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (document.querySelector("dialog[open], [role='dialog']")) return;
      if (detailRef.current?.contains(event.target as Node | null)) return;
      event.preventDefault();
      onBack();
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [paneActive, stack, open, onBack]);

  const swipe = useHorizontalSwipe({
    enabled: paneActive && stack && open,
    direction: 1,
    canStart: (event) => {
      const distance = event.clientX - event.currentTarget.getBoundingClientRect().left;
      return (
        distance >= 0 &&
        distance <= 24 &&
        (!(event.target instanceof Element) || !event.target.closest("[popover], dialog"))
      );
    },
    onMove(distance, width) {
      const root = rootRef.current;
      const masterElement = masterRef.current;
      const detailElement = detailRef.current;
      if (reduced || !root || !masterElement || !detailElement || width <= 0) return;
      cancelAnimations();
      const offset = distance / width;
      dragged.current = offset;
      root.setAttribute("data-dragging", "");
      root.style.setProperty("--hu-master-shade", String(0.18 * (1 - offset)));
      detailElement.style.transform = detailFrame(offset).transform;
      masterElement.style.transform = masterFrame(offset).transform;
    },
    onEnd(dismiss) {
      const from = dragged.current;
      const masterElement = masterRef.current;
      const detailElement = detailRef.current;
      clearDrag();
      if (
        from !== null &&
        !reduced &&
        detailElement &&
        masterElement &&
        typeof detailElement.animate === "function" &&
        typeof masterElement.animate === "function"
      ) {
        const options = { duration: MOTION_TOKENS.settle, easing: springEasing("settle") };
        const returning = [
          detailElement.animate([detailFrame(from), detailFrame(0)], options),
          masterElement.animate([masterFrame(from), masterFrame(0)], options),
        ];
        animations.current = returning;
        rootRef.current?.setAttribute("data-settling", "");
        void Promise.allSettled(returning.map(({ finished }) => finished)).then(() => {
          if (animations.current !== returning) return;
          rootRef.current?.removeAttribute("data-settling");
          animations.current = [];
        });
      }
      if (dismiss) onBack();
    },
  });

  const detailActive = !stack || open;
  const body = stack && !open ? (motion?.direction === "closing" ? held.current : null) : detail;
  const state = !stack ? undefined : open ? "open" : "closed";

  return (
    <div
      ref={rootRef}
      className={`hu-master-detail ${className}`.trim()}
      data-layout={layout}
      data-detail={state}
      data-moving={motion?.direction}
      style={masterWidth ? ({ "--hu-master-width": masterWidth } as React.CSSProperties) : undefined}
      data-testid={testId}
      onPointerDown={(event) => {
        // During a push, presses over the inert master hit this background and could blur the detail.
        if (stack && open && event.target === event.currentTarget) event.preventDefault();
      }}
    >
      <div
        ref={masterRef}
        className={`hu-master-detail-master ${masterClassName}`.trim()}
        inert={stack && open}
        aria-hidden={stack && open ? true : undefined}
        onClickCapture={remember}
        onFocusCapture={remember}
      >
        {master}
      </div>
      {!stack && separator}
      <div
        ref={detailRef}
        className={`hu-master-detail-detail ${detailClassName}`.trim()}
        tabIndex={-1}
        inert={!detailActive}
        aria-hidden={!detailActive ? true : undefined}
        onKeyDown={onDetailKeyDown}
        {...swipe}
      >
        {stack ? (
          <button
            type="button"
            className="hu-master-detail-back"
            data-back-action={backAction}
            onClick={onBack}
            data-testid={testId ? `${testId}-back` : undefined}
          >
            <ChevronLeft size={16} aria-hidden />
            <span>返回{backLabel}</span>
          </button>
        ) : null}
        <div className="hu-master-detail-body">{body}</div>
      </div>
    </div>
  );
}
