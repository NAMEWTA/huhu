import { Check, MoreHorizontal, Trash2 } from "lucide-react";
import * as React from "react";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

export interface SwipeRightAction {
  /** Shown on the leading panel while it is pulled out, for example "完成". */
  label: string;
  /** How far (px) the leading panel must be pulled before release triggers the action. Default 90. */
  threshold?: number;
  /** Runs once on release past the threshold; the row springs back by itself. */
  onTrigger(): void;
}

export interface SwipeActionRowProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children" | "onSubmit"> {
  /** The row face. Put the primary control here; it is what the swipe slides away. */
  children: React.ReactNode;
  /** The object's name: the revealed button reads "删除 <label>" and the "…" button is named "<label>的操作". */
  label: string;
  /**
   * The user pressed the revealed delete button. This only requests the confirmation (07); the row never deletes
   * itself. The invoker is the button that was pressed, for the dialog's focus return.
   */
  onDelete(invoker: HTMLElement): void;
  /** Delete is unavailable (read-only vault, missing permission): the button stays visible but cannot be pressed. */
  disabled?: boolean;
  disabledReason?: string;
  /** Optional right swipe (touch and coarse pointers only). Off when omitted. */
  swipeRight?: SwipeRightAction;
  /** Set only after the delete receipt said `removed`: the row's height eases to zero, then `onCollapsed` runs once. */
  collapsing?: boolean;
  onCollapsed?(): void;
  testId?: string;
}

interface OpenRow {
  close(): void;
}
/** One row per document is open at a time: revealing another row folds the previous one back. */
let openRow: OpenRow | null = null;

const DEFAULT_THRESHOLD = 90;
const LEAD_RATIO = 1.4;

/**
 * A list row that reveals a red delete button when it is swiped left on touch or coarse pointers, or when its
 * trailing "…" button is pressed (keyboard reachable on every device). It uses the browser's own scroll snapping, so
 * vertical scrolling keeps priority and a mouse drag never moves the row. Swiping only reveals; deleting is a separate
 * press that goes to the confirmation. An optional right swipe past a threshold triggers one caller action.
 */
export function SwipeActionRow({ children, label, onDelete, disabled = false, disabledReason, swipeRight, collapsing = false, onCollapsed, className = "", testId, ...rest }: SwipeActionRowProps) {
  const { reduced } = useMotionPolicy();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const leadRef = React.useRef<HTMLDivElement>(null);
  const trailRef = React.useRef<HTMLButtonElement>(null);
  const [open, setOpen] = React.useState(false);
  const programmatic = React.useRef<number | null>(null);
  const lastScroll = React.useRef(0);
  const focusDelete = React.useRef(false);
  const collapsed = React.useRef(false);
  /** Identifier of the touch that started the current right swipe; other fingers never end it. */
  const gesture = React.useRef<number | null>(null);
  /** Held (a timer id) from a trigger until the row is back at rest, so one swipe can only trigger once. */
  const lock = React.useRef<number | null>(null);
  const threshold = swipeRight?.threshold ?? DEFAULT_THRESHOLD;
  const leadWidth = swipeRight ? Math.round(threshold * LEAD_RATIO) : 0;
  const latest = React.useRef({ reduced, onCollapsed, swipeRight, threshold, leadWidth });
  React.useLayoutEffect(() => {
    latest.current = { reduced, onCollapsed, swipeRight, threshold, leadWidth };
  });

  const rest0 = () => latest.current.leadWidth;
  const behavior = (): ScrollBehavior => (latest.current.reduced ? "instant" : "smooth");
  const scrollToLeft = (left: number, smooth: boolean) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    if (typeof scroller.scrollTo === "function") scroller.scrollTo({ left, behavior: smooth ? behavior() : "instant" });
    else scroller.scrollLeft = left;
  };

  /** Ignore scroll-driven state while a scroll this component started is still travelling. */
  const holdScroll = () => {
    if (programmatic.current !== null) window.clearTimeout(programmatic.current);
    programmatic.current = window.setTimeout(() => (programmatic.current = null), 400);
  };

  const close = React.useCallback(() => {
    holdScroll();
    setOpen(false);
    scrollToLeft(rest0(), true);
  }, []);
  const handle = React.useRef<OpenRow>({ close });
  handle.current.close = close;

  // The row rests on its face; with a leading panel that means scrolled past it.
  React.useLayoutEffect(() => {
    scrollToLeft(leadWidth, false);
  }, [leadWidth]);

  const unlock = () => {
    if (lock.current === null) return;
    window.clearTimeout(lock.current);
    lock.current = null;
  };

  const update = () => {
    const scroller = scrollerRef.current;
    if (scroller && lock.current !== null && scroller.scrollLeft >= latest.current.leadWidth - 1) unlock();
    if (!scroller || programmatic.current !== null) return;
    lastScroll.current = performance.now();
    const trail = trailRef.current?.offsetWidth ?? 0;
    const expanded = scroller.scrollLeft - rest0() > trail / 2;
    setOpen((current) => (current === expanded ? current : expanded));
  };

  React.useEffect(() => {
    if (!open) return;
    if (openRow && openRow !== handle.current) openRow.close();
    openRow = handle.current;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) close();
    };
    document.addEventListener("pointerdown", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      if (openRow === handle.current) openRow = null;
    };
  }, [open, close]);

  React.useEffect(() => {
    if (open && focusDelete.current) trailRef.current?.focus({ preventScroll: true });
    focusDelete.current = false;
  }, [open]);

  const toggle = (event: React.MouseEvent) => {
    const show = !open;
    // detail === 0: a keyboard (or assistive technology) activation, so the revealed button receives focus.
    focusDelete.current = show && event.detail === 0 && !disabled;
    holdScroll();
    setOpen(show);
    const scroller = scrollerRef.current;
    const max = scroller ? Math.max(0, scroller.scrollWidth - scroller.clientWidth) : 0;
    scrollToLeft(show ? Math.max(max, rest0() + (trailRef.current?.offsetWidth ?? 0)) : rest0(), true);
  };

  // A tap on a revealed row folds it back instead of opening the row; a click that ends a swipe is swallowed.
  const guardClick = (event: React.MouseEvent) => {
    if (event.target instanceof Element && event.target.closest(".hu-swipe-row-more")) return;
    if (open || performance.now() - lastScroll.current < 120) {
      event.preventDefault();
      event.stopPropagation();
      if (open) close();
    }
  };

  const touchStart = (event: React.TouchEvent) => {
    if (!latest.current.swipeRight || gesture.current !== null || lock.current !== null) return;
    gesture.current = event.changedTouches[0]?.identifier ?? null;
  };

  // Only the finger that started the swipe can end it, and a trigger locks the row until it has sprung back.
  const touchEnd = (event: React.TouchEvent) => {
    const id = gesture.current;
    if (id === null || !Array.from(event.changedTouches).some((touch) => touch.identifier === id)) return;
    gesture.current = null;
    const scroller = scrollerRef.current;
    const action = latest.current.swipeRight;
    if (!scroller || !action || lock.current !== null) return;
    const pulled = latest.current.leadWidth - scroller.scrollLeft;
    if (pulled < latest.current.threshold) return;
    lock.current = window.setTimeout(unlock, 600);
    action.onTrigger();
    scrollToLeft(latest.current.leadWidth, true);
  };

  // The system took the gesture away (a call, a palm): that is never a "done", the row just goes back to rest.
  const touchCancel = () => {
    if (gesture.current === null) return;
    gesture.current = null;
    if (latest.current.swipeRight) scrollToLeft(latest.current.leadWidth, true);
  };

  // Height eases to zero only after the owner saw the deletion receipt; the owner unmounts the row in onCollapsed.
  React.useLayoutEffect(() => {
    if (!collapsing) {
      collapsed.current = false;
      return;
    }
    const root = rootRef.current;
    const done = () => {
      if (collapsed.current) return;
      collapsed.current = true;
      latest.current.onCollapsed?.();
    };
    if (!root || reduced || typeof root.animate !== "function") {
      done();
      return;
    }
    const height = root.getBoundingClientRect().height;
    const animation = root.animate(
      [
        { height: `${height}px`, opacity: 1 },
        { height: "0px", opacity: 0 },
      ],
      { duration: MOTION_TOKENS.exit, easing: MOTION_TOKENS.easeInOut, fill: "forwards" },
    );
    let live = true;
    void animation.finished.then(
      () => live && done(),
      () => undefined,
    );
    return () => {
      live = false;
      animation.cancel();
      // A preference flip mid-way ends the collapse at once instead of leaving a half-height row.
      if (latest.current.reduced) done();
    };
  }, [collapsing, reduced]);

  React.useEffect(
    () => () => {
      if (openRow === handle.current) openRow = null;
      if (programmatic.current !== null) window.clearTimeout(programmatic.current);
      if (lock.current !== null) window.clearTimeout(lock.current);
    },
    [],
  );

  return (
    <div {...rest} ref={rootRef} className={`hu-swipe-row ${className}`.trim()} data-open={open ? "" : undefined} data-collapsing={collapsing ? "" : undefined} data-testid={testId}>
      <div
        ref={scrollerRef}
        className="hu-swipe-row-scroller"
        style={swipeRight ? ({ "--hu-swipe-lead": `${leadWidth}px` } as React.CSSProperties) : undefined}
        onScroll={update}
        onScrollEnd={() => {
          if (programmatic.current !== null) {
            window.clearTimeout(programmatic.current);
            programmatic.current = null;
          }
          update();
        }}
        onTouchStart={touchStart}
        onTouchEnd={touchEnd}
        onTouchCancel={touchCancel}
      >
        {swipeRight ? (
          <div ref={leadRef} className="hu-swipe-row-lead" aria-hidden="true">
            <Check size={16} aria-hidden />
            <span>{swipeRight.label}</span>
          </div>
        ) : null}
        <div className="hu-swipe-row-face" onClickCapture={guardClick}>
          <div className="hu-swipe-row-content">{children}</div>
          <button type="button" className="hu-swipe-row-more hu-icon-btn" aria-label={`${label}的操作`} title={`${label}的操作`} aria-expanded={open} onClick={toggle}>
            <MoreHorizontal size={16} aria-hidden />
          </button>
        </div>
        <button
          ref={trailRef}
          type="button"
          className="hu-swipe-row-delete"
          aria-label={`删除 ${label}`}
          title={disabled ? disabledReason : `删除 ${label}`}
          tabIndex={open && !disabled ? 0 : -1}
          aria-hidden={open ? undefined : true}
          disabled={disabled}
          onClick={(event) => onDelete(event.currentTarget)}
        >
          <Trash2 size={16} aria-hidden />
          <span className="hu-swipe-row-delete-label">删除</span>
          <span className="hu-swipe-row-delete-name">{label}</span>
        </button>
      </div>
    </div>
  );
}
