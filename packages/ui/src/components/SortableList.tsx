import { ChevronDown, ChevronUp, GripVertical } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { MOTION_TOKENS, springEasing, useMotionPolicy } from "./motion.js";
import { IconButton } from "./ui.js";

/** 触屏与粗指针在手柄上按住这么久才拾起，期间滑动一律交还给滚动。 */
export const SORTABLE_LONG_PRESS_MS = 280;
const TOUCH_SLOP = 6;
const MOUSE_SLOP = 3;
/** 键盘与按钮移动后焦点会回到原控件，读屏会先读焦点。稍后再播报位置，避免被吞掉。 */
const REFOCUS_ANNOUNCE_DELAY = 500;
const PENDING_LIFETIME = 1000;
const EDGE_SCROLL_SPEED = 0.7;

export interface SortableMove {
  id: string;
  from: number;
  to: number;
  source: "pointer" | "keyboard" | "button";
}

export interface SortableAnnouncements {
  picked(label: string, position: number, count: number): string;
  moved(label: string, position: number, count: number, move: SortableMove, nextIds: readonly string[]): string;
  cancelled(label: string): string;
}

const defaultAnnouncements: SortableAnnouncements = {
  picked: (label, position, count) => `已拿起 ${label}，第 ${position} 项，共 ${count} 项`,
  moved: (label, position, count) => `${label}，第 ${position} 项，共 ${count} 项`,
  cancelled: (label) => `已取消移动 ${label}`,
};

export interface SortableItemProps {
  "data-sortable-id": string;
  "data-sortable-lifted": "" | undefined;
}

/** 只有手柄接受拖动。展开到 button 上即可，消费者不需要自己处理指针与键盘。 */
export interface SortableHandleProps {
  disabled: boolean;
  "data-sortable-handle": "";
  "aria-keyshortcuts": string;
  onPointerDown(event: PointerEvent<HTMLElement>): void;
  onPointerMove(event: PointerEvent<HTMLElement>): void;
  onPointerUp(event: PointerEvent<HTMLElement>): void;
  onPointerCancel(event: PointerEvent<HTMLElement>): void;
  onLostPointerCapture(event: PointerEvent<HTMLElement>): void;
  onContextMenu(event: { currentTarget: EventTarget; preventDefault(): void }): void;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
}

export interface SortableMoveProps {
  disabled: boolean;
  "data-sortable-move": "up" | "down";
  onClick(): void;
}

export interface SortableItemControls {
  id: string;
  index: number;
  count: number;
  lifted: boolean;
  disabled: boolean;
  itemProps: SortableItemProps;
  handleProps: SortableHandleProps;
  moveUpProps: SortableMoveProps;
  moveDownProps: SortableMoveProps;
}

export interface UseSortableOptions {
  /** 当前真实顺序。拖动、方向键和按钮都只在释放或确认时通过 onReorder 提议新顺序，由调用方写入。 */
  ids: readonly string[];
  labelFor(id: string): string;
  onReorder(nextIds: string[], move: SortableMove): void;
  /** 禁用或只读：手柄、方向键与上/下移全部失效。 */
  disabled?: boolean;
  /** 条目所在的容器。省略时使用返回的 containerRef。条目靠 data-sortable-id 识别。 */
  containerRef?: { readonly current: HTMLElement | null };
  /** 提供后不渲染内置的 aria-live 区域，播报文字交给调用方自己的状态区。 */
  onAnnounce?(message: string): void;
  announcements?: Partial<SortableAnnouncements>;
}

interface Slot {
  id: string;
  element: HTMLElement;
  top: number;
  height: number;
}

interface Gesture {
  id: string;
  pointerId: number;
  handle: HTMLElement;
  longPress: boolean;
  startX: number;
  startY: number;
  clientY: number;
  active: boolean;
  timer: number | undefined;
  frame: number | undefined;
  frameTime: number;
  slots: Slot[];
  source: number;
  target: number;
  scroller: HTMLElement | null;
  scrollStart: number;
  onEscape: ((event: globalThis.KeyboardEvent) => void) | undefined;
  /** Non-passive: once the row is picked up the finger drags it, it does not scroll the page. */
  onTouchMove: ((event: TouchEvent) => void) | undefined;
}

interface Snapshot {
  tops: Map<string, number>;
  scroll: number;
  at: number;
  fromKey: string;
}

interface PendingFocus {
  id: string;
  target: "handle" | "up" | "down";
  at: number;
  fromKey: string;
}

function findItem(container: HTMLElement, id: string): HTMLElement | null {
  for (const element of container.querySelectorAll<HTMLElement>("[data-sortable-id]")) {
    if (element.dataset["sortableId"] === id) return element;
  }
  return null;
}

function scrollParent(from: HTMLElement): HTMLElement {
  const document = from.ownerDocument;
  for (let node = from.parentElement; node && node !== document.body; node = node.parentElement) {
    const overflow = document.defaultView?.getComputedStyle(node).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

function scrollBounds(scroller: HTMLElement): { top: number; bottom: number } {
  const document = scroller.ownerDocument;
  if (scroller === document.documentElement || scroller === document.scrollingElement || scroller === document.body)
    return { top: 0, bottom: document.defaultView?.innerHeight ?? 0 };
  const rect = scroller.getBoundingClientRect();
  return { top: rect.top, bottom: rect.bottom };
}

function needsLongPress(event: PointerEvent<HTMLElement>): boolean {
  if (event.pointerType === "mouse") return false;
  if (event.pointerType === "touch") return true;
  return typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}

function moved(ids: readonly string[], from: number, to: number): string[] {
  const next = [...ids];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

export function useSortable(options: UseSortableOptions) {
  const { ids, disabled = false } = options;
  const { reduced } = useMotionPolicy();
  const ownContainer = useRef<HTMLDivElement>(null);
  // The list renders its own container. Callers that host the items elsewhere pass theirs in.
  const containerRef = (options.containerRef ?? ownContainer) as RefObject<HTMLDivElement | null>;
  const [lifted, setLifted] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const gesture = useRef<Gesture | null>(null);
  const announceTimer = useRef<number | undefined>(undefined);
  const pendingFlip = useRef<Snapshot | null>(null);
  /** FLIP animations still playing, so a switch to reduced motion can end them where they stand. */
  const flips = useRef(new Set<Animation>());
  const pendingFocus = useRef<PendingFocus | null>(null);
  const latest = useRef({ ...options, ids, disabled, reduced });
  useLayoutEffect(() => {
    latest.current = { ...options, ids, disabled, reduced };
  });
  const orderKey = ids.join("\u0000");
  const announcements = (): SortableAnnouncements => ({ ...defaultAnnouncements, ...latest.current.announcements });

  function announce(text: string, delay = 0) {
    window.clearTimeout(announceTimer.current);
    const publish = () => (latest.current.onAnnounce ? latest.current.onAnnounce(text) : setMessage(text));
    if (delay > 0) announceTimer.current = window.setTimeout(publish, delay);
    else publish();
  }

  function snapshot(fromKey: string): Snapshot | null {
    const container = containerRef.current;
    if (!container) return null;
    const scroll = scrollParent(container).scrollTop;
    const tops = new Map<string, number>();
    for (const id of latest.current.ids) {
      const element = findItem(container, id);
      if (element) tops.set(id, element.getBoundingClientRect().top + scroll);
    }
    return { tops, scroll, at: Date.now(), fromKey };
  }

  /** FLIP：先量好旧位置，真实顺序提交后让条目从旧位置滑到新位置。 */
  function flip(container: HTMLElement, before: Snapshot, raised?: string) {
    if (latest.current.reduced) return;
    const scroll = scrollParent(container).scrollTop;
    for (const [id, oldTop] of before.tops) {
      const element = findItem(container, id);
      if (!element || typeof element.animate !== "function") continue;
      const delta = oldTop - (element.getBoundingClientRect().top + scroll);
      if (!delta) continue;
      if (id === raised) element.style.zIndex = "2";
      const animation = element.animate(
        { translate: [`0px ${delta}px`, "0px 0px"] },
        { duration: MOTION_TOKENS.move, easing: springEasing(id === raised ? "settle" : "smooth") },
      );
      flips.current.add(animation);
      void animation.finished
        .catch(() => undefined)
        .then(() => {
          flips.current.delete(animation);
          if (id === raised) element.style.zIndex = "";
        });
    }
  }

  // Reduced motion switched on while rows are still gliding: they land in their final place at once.
  useLayoutEffect(() => {
    if (reduced) for (const animation of flips.current) animation.finish();
  }, [reduced]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const flipFrom = pendingFlip.current;
    const focusOn = pendingFocus.current;
    pendingFlip.current = null;
    pendingFocus.current = null;
    if (!container) return;
    const fresh = (at: number, fromKey: string) => Date.now() - at < PENDING_LIFETIME && fromKey !== orderKey;
    if (focusOn && fresh(focusOn.at, focusOn.fromKey)) {
      const item = findItem(container, focusOn.id);
      const pick = (kind: "handle" | "up" | "down") =>
        item?.querySelector<HTMLElement>(
          kind === "handle" ? "[data-sortable-handle]" : `[data-sortable-move="${kind}"]`,
        );
      const order =
        focusOn.target === "handle"
          ? (["handle"] as const)
          : focusOn.target === "up"
            ? (["up", "down", "handle"] as const)
            : (["down", "up", "handle"] as const);
      const target = order.map(pick).find((element) => element && !(element as HTMLButtonElement).disabled);
      target?.focus({ preventScroll: true });
      // Keep the whole moved row visible before measuring the new positions.
      if (target) item?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
    if (flipFrom && fresh(flipFrom.at, flipFrom.fromKey)) flip(container, flipFrom, focusOn?.id);
  }, [orderKey]);

  function propose(
    id: string,
    from: number,
    to: number,
    source: SortableMove["source"],
    before: Snapshot | null,
    focus: PendingFocus["target"],
  ) {
    const { ids: current, labelFor, onReorder } = latest.current;
    const next = moved(current, from, to);
    const move: SortableMove = { id, from, to, source };
    pendingFlip.current = before;
    pendingFocus.current = { id, target: focus, at: Date.now(), fromKey: current.join("\u0000") };
    onReorder(next, move);
    announce(
      announcements().moved(labelFor(id), to + 1, next.length, move, next),
      source === "pointer" ? 0 : REFOCUS_ANNOUNCE_DELAY,
    );
  }

  function step(id: string, offset: -1 | 1, source: "keyboard" | "button", focus: PendingFocus["target"]) {
    const { ids: current, disabled: off } = latest.current;
    const from = current.indexOf(id);
    const to = from + offset;
    if (off || gesture.current || from < 0 || to < 0 || to >= current.length) return;
    propose(id, from, to, source, snapshot(current.join("\u0000")), focus);
  }

  function place(active: Gesture) {
    const { slots, source } = active;
    const origin = slots[source]!;
    const scroll = active.scroller ? active.scroller.scrollTop - active.scrollStart : 0;
    const delta = active.clientY - active.startY + scroll;
    const center = origin.top + origin.height / 2 + delta;
    const target = slots.filter((slot, index) => index !== source && slot.top + slot.height / 2 < center).length;
    active.target = target;
    const next = slots[source + 1];
    const previous = slots[source - 1];
    const gap = next
      ? next.top - (origin.top + origin.height)
      : previous
        ? origin.top - (previous.top + previous.height)
        : 0;
    const distance = origin.height + gap;
    slots.forEach((slot, index) => {
      if (index === source) {
        slot.element.style.translate = `0px ${delta}px`;
        return;
      }
      const shift = index > source && index <= target ? -distance : index < source && index >= target ? distance : 0;
      slot.element.style.translate = shift ? `0px ${shift}px` : "";
    });
  }

  function edgeSpeed(active: Gesture, elapsed: number): number {
    if (!active.scroller) return 0;
    const { top, bottom } = scrollBounds(active.scroller);
    const zone = Math.min(active.slots[active.source]!.height, (bottom - top) / 3);
    if (zone <= 0) return 0;
    if (active.clientY < top + zone)
      return -Math.min(2, (top + zone - active.clientY) / zone) * EDGE_SCROLL_SPEED * elapsed;
    if (active.clientY > bottom - zone)
      return Math.min(2, (active.clientY - (bottom - zone)) / zone) * EDGE_SCROLL_SPEED * elapsed;
    return 0;
  }

  function autoScroll(active: Gesture) {
    if (active.frame !== undefined || !active.active || !active.scroller || edgeSpeed(active, 16) === 0) return;
    active.frameTime = performance.now();
    const tick = (now: number) => {
      active.frame = undefined;
      if (gesture.current !== active || !active.scroller) return;
      const amount = edgeSpeed(active, Math.min(now - active.frameTime, 48));
      active.frameTime = now;
      if (amount === 0) return;
      active.scroller.scrollTop += amount;
      place(active);
      active.frame = window.requestAnimationFrame(tick);
    };
    active.frame = window.requestAnimationFrame(tick);
  }

  function pickUp(active: Gesture): boolean {
    const container = containerRef.current;
    const { ids: current, reduced: still, labelFor } = latest.current;
    if (!container) return false;
    for (const animation of flips.current) animation.finish();
    flips.current.clear();
    const slots: Slot[] = [];
    for (const id of current) {
      const element = findItem(container, id);
      if (!element) return false;
      const rect = element.getBoundingClientRect();
      slots.push({ id, element, top: rect.top, height: rect.height });
    }
    active.slots = slots;
    active.source = current.indexOf(active.id);
    active.target = active.source;
    active.scroller = scrollParent(container);
    active.scrollStart = active.scroller.scrollTop;
    active.active = true;
    window.clearTimeout(active.timer);
    slots.forEach((slot, index) => {
      slot.element.style.setProperty(
        "--hu-sortable-shift-duration",
        index === active.source || still ? "var(--motion-instant)" : "var(--motion-spatial-fast)",
      );
    });
    setLifted(active.id);
    announce(announcements().picked(labelFor(active.id), active.source + 1, current.length));
    return true;
  }

  function finish(active: Gesture, outcome: "drop" | "escape" | "abort") {
    if (gesture.current !== active) return;
    gesture.current = null;
    window.clearTimeout(active.timer);
    if (active.frame !== undefined) window.cancelAnimationFrame(active.frame);
    if (active.onEscape) active.handle.ownerDocument.removeEventListener("keydown", active.onEscape, true);
    if (active.onTouchMove) active.handle.removeEventListener("touchmove", active.onTouchMove);
    try {
      if (active.handle.hasPointerCapture?.(active.pointerId)) active.handle.releasePointerCapture(active.pointerId);
    } catch {
      // The capture already ended with the element.
    }
    if (!active.active) return;
    const { ids: current, labelFor } = latest.current;
    const key = current.join("\u0000");
    const before = outcome === "abort" ? null : snapshot(key);
    for (const slot of active.slots) {
      slot.element.style.translate = "";
      slot.element.style.removeProperty("--hu-sortable-shift-duration");
    }
    setLifted(null);
    if (outcome === "drop" && active.target !== active.source) {
      propose(active.id, active.source, active.target, "pointer", before, "handle");
      return;
    }
    const container = containerRef.current;
    if (before && container) flip(container, before, active.id);
    if (outcome !== "drop") announce(announcements().cancelled(labelFor(active.id)));
  }

  function begin(event: PointerEvent<HTMLElement>, id: string) {
    if (latest.current.disabled || gesture.current || event.button !== 0 || event.isPrimary === false) return;
    const handle = event.currentTarget;
    const active: Gesture = {
      id,
      pointerId: event.pointerId,
      handle,
      longPress: needsLongPress(event),
      startX: event.clientX,
      startY: event.clientY,
      clientY: event.clientY,
      active: false,
      timer: undefined,
      frame: undefined,
      frameTime: 0,
      slots: [],
      source: -1,
      target: -1,
      scroller: null,
      scrollStart: 0,
      onEscape: undefined,
      onTouchMove: undefined,
    };
    gesture.current = active;
    try {
      handle.setPointerCapture?.(event.pointerId);
    } catch {
      // A pointer that already ended cannot be captured.
    }
    active.onEscape = (key) => {
      if (key.key !== "Escape") return;
      if (active.active) {
        key.preventDefault();
        key.stopPropagation();
        finish(active, "escape");
      } else finish(active, "abort");
    };
    handle.ownerDocument.addEventListener("keydown", active.onEscape, true);
    // The handle keeps native vertical scrolling (touch-action: pan-y) until the long press has picked the row up.
    active.onTouchMove = (touch) => {
      if (active.active && touch.cancelable) touch.preventDefault();
    };
    handle.addEventListener("touchmove", active.onTouchMove, { passive: false });
    if (active.longPress) {
      active.timer = window.setTimeout(() => {
        if (gesture.current === active && !active.active && pickUp(active)) place(active);
      }, SORTABLE_LONG_PRESS_MS);
    }
  }

  function track(event: PointerEvent<HTMLElement>) {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    active.clientY = event.clientY;
    if (!active.active) {
      const distance = Math.hypot(event.clientX - active.startX, event.clientY - active.startY);
      if (active.longPress) {
        // Moving before the press matured is a scroll attempt, not a pick-up.
        if (distance > TOUCH_SLOP) finish(active, "abort");
        return;
      }
      if (distance < MOUSE_SLOP || !pickUp(active)) return;
    }
    place(active);
    autoScroll(active);
  }

  function release(event: PointerEvent<HTMLElement>, outcome: "drop" | "abort") {
    const active = gesture.current;
    if (active && active.pointerId === event.pointerId) finish(active, outcome);
  }

  useEffect(() => {
    if (disabled && gesture.current) finish(gesture.current, "abort");
  }, [disabled]);

  useEffect(
    () => () => {
      window.clearTimeout(announceTimer.current);
      if (gesture.current) finish(gesture.current, "abort");
    },
    [],
  );

  function controls(id: string): SortableItemControls {
    const index = ids.indexOf(id);
    const move = (direction: "up" | "down"): SortableMoveProps => ({
      disabled: disabled || (direction === "up" ? index <= 0 : index < 0 || index >= ids.length - 1),
      "data-sortable-move": direction,
      onClick: () => step(id, direction === "up" ? -1 : 1, "button", direction),
    });
    return {
      id,
      index,
      count: ids.length,
      lifted: lifted === id,
      disabled,
      itemProps: { "data-sortable-id": id, "data-sortable-lifted": lifted === id ? "" : undefined },
      handleProps: {
        disabled,
        "data-sortable-handle": "",
        "aria-keyshortcuts": "ArrowUp ArrowDown",
        onPointerDown: (event) => begin(event, id),
        onPointerMove: track,
        onPointerUp: (event) => release(event, "drop"),
        onPointerCancel: (event) => release(event, "abort"),
        onLostPointerCapture: (event) => release(event, "abort"),
        onContextMenu: (event) => {
          if (gesture.current && gesture.current.handle === event.currentTarget) event.preventDefault();
        },
        onKeyDown: (event) => {
          if (
            (event.key !== "ArrowUp" && event.key !== "ArrowDown") ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey
          )
            return;
          event.preventDefault();
          step(id, event.key === "ArrowUp" ? -1 : 1, "keyboard", "handle");
        },
      },
      moveUpProps: move("up"),
      moveDownProps: move("down"),
    };
  }

  return {
    containerRef,
    containerProps: { "data-sortable-sorting": lifted === null ? undefined : "" } as {
      "data-sortable-sorting": "" | undefined;
    },
    controls,
    liveRegion: options.onAnnounce ? null : (
      <div className="hu-sortable-live" aria-live="polite" aria-atomic="true">
        {message}
      </div>
    ),
  };
}

/** 手柄加上/下移按钮。调用方也可以只取需要的 props 自己组合。 */
export function SortableControls({
  controls,
  label,
  buttons = true,
}: {
  controls: SortableItemControls;
  label: string;
  buttons?: boolean;
}) {
  return (
    <span className="hu-sortable-controls">
      <IconButton {...controls.handleProps} icon={GripVertical} label={`调整${label}的位置`} />
      {buttons ? (
        <>
          <IconButton {...controls.moveUpProps} icon={ChevronUp} label={`上移${label}`} />
          <IconButton {...controls.moveDownProps} icon={ChevronDown} label={`下移${label}`} />
        </>
      ) : null}
    </span>
  );
}

export interface SortableListProps<T> extends Omit<UseSortableOptions, "ids" | "labelFor" | "containerRef"> {
  items: readonly T[];
  getId(item: T): string;
  getLabel(item: T): string;
  renderItem(item: T, controls: SortableItemControls): ReactNode;
  as?: "ul" | "ol" | "div";
  className?: string;
  itemClassName?: string;
  "aria-label"?: string;
}

/** 用户自定顺序的列表：手柄长按/拖动、方向键、上/下移和读屏播报共用同一条提议顺序的路径。 */
export function SortableList<T>({
  items,
  getId,
  getLabel,
  renderItem,
  as = "ul",
  className = "",
  itemClassName = "",
  "aria-label": ariaLabel,
  ...options
}: SortableListProps<T>) {
  const labels = new Map(items.map((item) => [getId(item), getLabel(item)]));
  const sorting = useSortable({ ...options, ids: items.map(getId), labelFor: (id) => labels.get(id) ?? id });
  // ul, ol and div share the props used here; li and div are the matching item tags.
  const List = as as "div";
  const Item = (as === "div" ? "div" : "li") as "div";
  return (
    <>
      <List
        ref={sorting.containerRef}
        className={`hu-sortable-list ${className}`.trim()}
        aria-label={ariaLabel}
        {...sorting.containerProps}
      >
        {items.map((item) => {
          const controls = sorting.controls(getId(item));
          return (
            <Item key={controls.id} className={`hu-sortable-item ${itemClassName}`.trim()} {...controls.itemProps}>
              {renderItem(item, controls)}
            </Item>
          );
        })}
      </List>
      {sorting.liveRegion}
    </>
  );
}
