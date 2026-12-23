import * as React from "react";
import { controlMotion } from "./control-motion.js";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

export interface SwipeCategory<T extends string = string> {
  value: T;
  label: React.ReactNode;
  /** Full name for a shortened or icon-only label. */
  accessibleLabel?: string;
  /** Shown beside the label. It is the tab's accessible description, so the accessible name stays the label. */
  count?: number;
  disabled?: boolean;
  testId?: string;
}

export interface SwipeCategoryBarProps<T extends string = string> {
  categories: readonly SwipeCategory<T>[];
  value: T;
  onChange(value: T): void;
  /** Accessible name of the tablist. */
  label: string;
  /**
   * Content of one category. When omitted the component is only the category bar (no tabpanels), for filters whose
   * result list lives elsewhere. Panels beside the current one are mounted only while a swipe or switch is moving.
   */
  renderPanel?(value: T): React.ReactNode;
  /** Use content when an outer page owns vertical scrolling and the selected panel supplies the height. */
  panelLayout?: "fill" | "content";
  /** Rendered between the bar and the panels; it does not move with them. */
  toolbar?: React.ReactNode;
  animateCounts?: boolean;
  compact?: boolean;
  testId?: string;
}

interface Drag {
  pointerId: number;
  startX: number;
  startProgress: number;
  captured: boolean;
  /** Removes the document listeners that finish a press released outside the bar. */
  dispose(): void;
}

const DRAG_THRESHOLD = 6;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const trackTransform = (progress: number) => `translateX(${-progress * 100}%)`;
const indicatorTransform = (progress: number) => `translateX(${progress * 100}%)`;

/** Reads the progress the running animation has reached, from the indicator's computed transform. */
function readProgress(indicator: HTMLElement, fallback: number) {
  const match = /^matrix\(([^)]+)\)$/.exec(getComputedStyle(indicator).transform);
  const width = indicator.getBoundingClientRect().width;
  if (!match || width <= 0) return fallback;
  const tx = Number(match[1]?.split(",")[4]);
  return Number.isFinite(tx) ? tx / width : fallback;
}

/**
 * A category bar and its content track that share one continuous progress value. The underline and the panels move
 * together while the bar is dragged, snap to the nearest category on release, and a new gesture takes over from the
 * position the last one reached. Clicking, Arrow/Home/End keys and dragging all end in the same controlled `onChange`.
 * A vertical gesture is left to the browser (touch-action: pan-y) and a drag only starts on the bar itself, so row
 * swipes inside a panel are never competed with. Reduced motion lands in the final state at once.
 */
export function SwipeCategoryBar<T extends string = string>({
  categories,
  value,
  onChange,
  label,
  renderPanel,
  panelLayout = "fill",
  toolbar,
  animateCounts = false,
  compact,
  testId,
}: SwipeCategoryBarProps<T>) {
  const { reduced } = useMotionPolicy();
  const baseId = React.useId();
  const barRef = React.useRef<HTMLDivElement>(null);
  const trackRef = React.useRef<HTMLDivElement>(null);
  const indicatorRef = React.useRef<HTMLSpanElement>(null);
  const tabRefs = React.useRef(new Map<string, HTMLButtonElement>());
  const drag = React.useRef<Drag | null>(null);
  const finishRef = React.useRef<(pointerId: number, cancelled: boolean) => void>(() => undefined);
  const animations = React.useRef<Animation[]>([]);
  const suppressClick = React.useRef(false);
  const count = categories.length;
  const index = Math.max(
    0,
    categories.findIndex((category) => category.value === value),
  );
  const progress = React.useRef(index);
  const settledIndex = React.useRef(index);
  const [moving, setMoving] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const latest = React.useRef({ categories, onChange, reduced, index, count });
  React.useLayoutEffect(() => {
    latest.current = { categories, onChange, reduced, index, count };
  });

  const paint = React.useCallback((next: number) => {
    progress.current = next;
    if (trackRef.current) trackRef.current.style.transform = trackTransform(next);
    if (indicatorRef.current) indicatorRef.current.style.transform = indicatorTransform(next);
  }, []);

  /** Stops a running glide where it is, so the next gesture continues from the position it reached. */
  const stop = React.useCallback(() => {
    if (animations.current.length === 0) return;
    const indicator = indicatorRef.current;
    const reached = indicator ? readProgress(indicator, progress.current) : progress.current;
    for (const animation of animations.current) animation.cancel();
    animations.current = [];
    paint(reached);
  }, [paint]);

  /** Glides from wherever the progress is now to `target`, or jumps when motion is reduced. */
  const glide = React.useCallback(
    (target: number) => {
      stop();
      const from = progress.current;
      const track = trackRef.current;
      const indicator = indicatorRef.current;
      const distance = Math.abs(from - target);
      paint(target);
      settledIndex.current = target;
      if (distance === 0 || latest.current.reduced || !indicator || typeof indicator.animate !== "function") {
        setMoving(false);
        return;
      }
      const options = {
        duration: Math.max(1, Math.round(MOTION_TOKENS.move * Math.min(1, distance))),
        easing: MOTION_TOKENS.easeOut,
      };
      const next = [
        indicator.animate(
          [{ transform: indicatorTransform(from) }, { transform: indicatorTransform(target) }],
          options,
        ),
      ];
      if (track)
        next.push(track.animate([{ transform: trackTransform(from) }, { transform: trackTransform(target) }], options));
      animations.current = next;
      setMoving(true);
      void Promise.allSettled(next.map((animation) => animation.finished)).then(() => {
        if (animations.current === next) {
          animations.current = [];
          setMoving(false);
        }
      });
    },
    [paint, stop],
  );

  // The controlled value drives the resting position; a gesture that already glided there needs nothing more.
  React.useLayoutEffect(() => {
    if (!drag.current?.captured && settledIndex.current !== index) glide(index);
  }, [index, glide]);

  // The first mount places the bar and the track; later changes go through the effect above.
  React.useLayoutEffect(() => {
    paint(latest.current.index);
  }, [paint]);

  // A preference change in flight must not leave the swipe half-way.
  React.useLayoutEffect(() => {
    if (!reduced) return;
    for (const animation of animations.current) animation.cancel();
    animations.current = [];
    paint(latest.current.index);
    setMoving(false);
  }, [reduced, paint]);

  React.useLayoutEffect(
    () => () => {
      for (const animation of animations.current) animation.cancel();
      drag.current?.dispose();
    },
    [],
  );

  const select = (next: number, focus: boolean) => {
    const target = latest.current.categories[next];
    if (!target || target.disabled) return;
    if (focus) tabRefs.current.get(target.value)?.focus();
    if (target.value !== value) onChange(target.value);
  };

  const nearestEnabled = (from: number, step: 1 | -1) => {
    for (let i = from + step; i >= 0 && i < count; i += step) if (!categories[i]?.disabled) return i;
    return from;
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = nearestEnabled(index, 1);
    else if (event.key === "ArrowLeft") next = nearestEnabled(index, -1);
    else if (event.key === "Home") next = categories.findIndex((category) => !category.disabled);
    else if (event.key === "End")
      next = count - 1 - [...categories].reverse().findIndex((category) => !category.disabled);
    if (next === null) return;
    event.preventDefault();
    if (next >= 0) select(next, true);
  };

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary || count < 2) return;
    stop();
    drag.current?.dispose();
    const { pointerId } = event;
    // Before the bar captures the pointer, a release (or cancel) outside it never reaches the bar's own handlers;
    // the document hears it, so the bar can never be left half-way between two categories.
    const end = (up: PointerEvent) => {
      if (up.pointerId === pointerId) finishRef.current(pointerId, up.type === "pointercancel");
    };
    const doc = event.currentTarget.ownerDocument;
    doc.addEventListener("pointerup", end);
    doc.addEventListener("pointercancel", end);
    drag.current = {
      pointerId,
      startX: event.clientX,
      startProgress: progress.current,
      captured: false,
      dispose: () => {
        doc.removeEventListener("pointerup", end);
        doc.removeEventListener("pointercancel", end);
      },
    };
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const current = drag.current;
    const bar = barRef.current;
    if (!current || current.pointerId !== event.pointerId || !bar) return;
    const dx = event.clientX - current.startX;
    if (!current.captured) {
      if (Math.abs(dx) < DRAG_THRESHOLD) return;
      current.captured = true;
      setDragging(true);
      setMoving(true);
      bar.setPointerCapture?.(event.pointerId);
    }
    const slot = bar.getBoundingClientRect().width / count;
    if (slot <= 0) return;
    paint(clamp(current.startProgress + dx / slot, 0, count - 1));
  };

  const finishDrag = (pointerId: number, cancelled: boolean) => {
    const current = drag.current;
    if (!current || current.pointerId !== pointerId) return;
    drag.current = null;
    current.dispose();
    if (!current.captured) {
      // A press that only interrupted a glide must not leave the bar between two categories.
      if (Math.abs(progress.current - settledIndex.current) > 1e-6) glide(settledIndex.current);
      return;
    }
    barRef.current?.releasePointerCapture?.(pointerId);
    suppressClick.current = true;
    setTimeout(() => {
      suppressClick.current = false;
    }, 0);
    setDragging(false);
    if (cancelled) {
      glide(latest.current.index);
      return;
    }
    let target = clamp(Math.round(progress.current), 0, count - 1);
    // A slot that cannot be chosen is skipped back towards the current category.
    if (latest.current.categories[target]?.disabled) target = latest.current.index;
    glide(target);
    select(target, false);
  };

  React.useLayoutEffect(() => {
    finishRef.current = finishDrag;
  });

  const showAll = moving || dragging;
  const panels = renderPanel
    ? categories.map((category, i) => ({ category, i })).filter(({ i }) => showAll || i === index)
    : [];

  return (
    <div
      className="hu-swipe-categories"
      data-panel-layout={renderPanel ? panelLayout : undefined}
      data-dragging={dragging ? "" : undefined}
      data-testid={testId}
    >
      <div
        ref={barRef}
        role="tablist"
        aria-label={label}
        className="hu-swipe-bar"
        data-compact={compact || undefined}
        style={{ "--hu-swipe-count": count } as React.CSSProperties}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => finishDrag(event.pointerId, false)}
        onPointerCancel={(event) => finishDrag(event.pointerId, true)}
        onLostPointerCapture={(event) => finishDrag(event.pointerId, true)}
        onClickCapture={(event) => {
          if (!suppressClick.current) return;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {categories.map((category, i) => (
          <button
            key={category.value}
            ref={(element) => {
              if (element) tabRefs.current.set(category.value, element);
              else tabRefs.current.delete(category.value);
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${category.value}`}
            className="hu-swipe-tab"
            aria-label={category.accessibleLabel}
            title={category.accessibleLabel}
            aria-selected={i === index}
            aria-describedby={category.count === undefined ? undefined : `${baseId}-count-${category.value}`}
            tabIndex={i === index ? 0 : -1}
            disabled={category.disabled}
            data-value={category.value}
            data-testid={category.testId}
            onClick={() => select(i, false)}
          >
            <span className="hu-swipe-label">{category.label}</span>
            {category.count === undefined ? null : (
              <span
                key={animateCounts ? category.count : undefined}
                id={`${baseId}-count-${category.value}`}
                className={animateCounts ? `hu-swipe-count ${controlMotion.count}` : "hu-swipe-count"}
                aria-hidden="true"
              >
                {category.count}
              </span>
            )}
          </button>
        ))}
        <span ref={indicatorRef} className="hu-swipe-indicator" aria-hidden="true" />
      </div>
      {toolbar}
      {renderPanel ? (
        <div className="hu-swipe-viewport" data-moving={showAll ? "" : undefined}>
          <div ref={trackRef} className="hu-swipe-track">
            {panels.map(({ category, i }) => (
              <div
                key={category.value}
                role="tabpanel"
                aria-labelledby={`${baseId}-tab-${category.value}`}
                className="hu-swipe-panel"
                style={{ "--hu-swipe-index": i } as React.CSSProperties}
                data-value={category.value}
                inert={i !== index}
                aria-hidden={i !== index ? true : undefined}
              >
                {renderPanel(category.value)}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
