import { Check, MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import * as React from "react";
import { CollapsibleRow } from "./CollapsibleRow.js";
import { IconButton } from "./ui.js";
import { useMotionPolicy } from "./motion.js";

export interface SwipeRightAction {
  /** Shown on the leading panel while it is pulled out, for example "完成". */
  label: string;
  /** Pull distance (px) that must be exceeded before release triggers the action. Default 90. */
  threshold?: number;
  /** Runs once on release past the threshold; the row springs back by itself. */
  onTrigger(): void;
}

export interface SwipeActionRowProps extends React.AriaAttributes {
  role?: React.AriaRole;
  inert?: boolean;
  variant?: "list" | "marked" | "divided" | "translucent" | "plain";
  selected?: boolean;
  returnFocus?: "delete" | "trigger";
  moreAction?: "always" | "on-interaction" | "inset" | "delete";
  className?: never;
  style?: never;
  /** The row face. Put the primary control here; it is what the swipe slides away. */
  children: React.ReactNode;
  /** The object's name: the revealed button reads "删除 <label>" and the "…" button is named "<label>的操作". */
  label: string;
  /** A separate, always visible edit action on the closed face. */
  onEdit?(): void;
  /**
   * The user pressed the revealed delete button. This only requests the confirmation (07); the row never deletes
   * itself. The invoker is the dialog's return target, optionally the persistent trigger when the panel closes.
   */
  onDelete(invoker: HTMLElement): void;
  /** Delete is unavailable (read-only vault, missing permission): the button stays visible but cannot be pressed. */
  disabled?: boolean;
  disabledReason?: string;
  /** Optional right swipe (touch and coarse pointers only). Off when omitted. */
  swipeRight?: SwipeRightAction;
  /** Set only after the delete receipt said `removed`: the row leaves and then `onCollapsed` runs once. */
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
export function SwipeActionRow({
  children,
  label,
  onEdit,
  onDelete,
  disabled = false,
  disabledReason,
  swipeRight,
  collapsing = false,
  onCollapsed,
  className: _className,
  style: _style,
  variant = "plain",
  selected,
  moreAction = "always",
  returnFocus = "delete",
  testId,
  ...rest
}: SwipeActionRowProps) {
  const { reduced } = useMotionPolicy();
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const moreRef = React.useRef<HTMLButtonElement>(null);
  const trailRef = React.useRef<HTMLButtonElement>(null);
  const [open, setOpen] = React.useState(false);
  const [armed, setArmed] = React.useState(false);
  const programmatic = React.useRef<number | null>(null);
  const lastScroll = React.useRef(-Infinity);
  const press = React.useRef<{ left: number; mouse: boolean } | null>(null);
  const focusDelete = React.useRef(false);
  /** Identifier of the touch that started the current right swipe; other fingers never end it. */
  const gesture = React.useRef<number | null>(null);
  /** Held (a timer id) from a trigger until the row is back at rest, so one swipe can only trigger once. */
  const lock = React.useRef<number | null>(null);
  const threshold = swipeRight?.threshold ?? DEFAULT_THRESHOLD;
  const leadWidth = swipeRight ? Math.round(threshold * LEAD_RATIO) : 0;
  const latest = React.useRef({ reduced, swipeRight, threshold, leadWidth });
  React.useLayoutEffect(() => {
    latest.current = { reduced, swipeRight, threshold, leadWidth };
  });

  const rest0 = () => latest.current.leadWidth;
  const behavior = (): ScrollBehavior => (latest.current.reduced ? "instant" : "smooth");
  const releaseScroll = () => {
    if (programmatic.current !== null) window.clearTimeout(programmatic.current);
    programmatic.current = null;
  };

  const scrollToLeft = (left: number, smooth: boolean) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    // Ignore the native scroll and scrollend events from every programmatic move.
    releaseScroll();
    programmatic.current = window.setTimeout(releaseScroll, 400);
    if (typeof scroller.scrollTo === "function") scroller.scrollTo({ left, behavior: smooth ? behavior() : "instant" });
    else scroller.scrollLeft = left;
  };

  const close = React.useCallback(() => {
    setOpen(false);
    scrollToLeft(rest0(), true);
  }, []);
  const handle = React.useRef<OpenRow>({ close });
  handle.current.close = close;

  // The row rests on its face; with a leading panel that means scrolled past it.
  const viewportWidth = React.useRef(0);
  const previousLeadWidth = React.useRef(0);
  React.useLayoutEffect(() => {
    viewportWidth.current = scrollerRef.current?.clientWidth ?? 0;
    if (previousLeadWidth.current === leadWidth) return;
    previousLeadWidth.current = leadWidth;
    setOpen(false);
    setArmed(false);
    scrollToLeft(leadWidth, false);
  }, [leadWidth]);

  const unlock = () => {
    if (lock.current === null) return;
    window.clearTimeout(lock.current);
    lock.current = null;
  };

  const update = (event: React.UIEvent<HTMLDivElement>) => {
    const scroller = scrollerRef.current;
    if (scroller && lock.current !== null && scroller.scrollLeft >= latest.current.leadWidth - 1) unlock();
    if (!scroller) return;
    // A resize can snap a previously closed face to the trailing delete button.
    // Keep the chosen side unless this scroll is part of a user gesture.
    const width = scroller.clientWidth;
    if (width !== viewportWidth.current) {
      viewportWidth.current = width;
      if (width && gesture.current === null && !press.current) {
        scrollToLeft(rest0() + (open ? (trailRef.current?.offsetWidth ?? 0) : 0), false);
        return;
      }
    }
    if (programmatic.current !== null) return;
    if (gesture.current !== null) {
      const pastThreshold = rest0() - scroller.scrollLeft > latest.current.threshold;
      if (armed !== pastThreshold) setArmed(pastThreshold);
    }
    // Resize and focus can deliver a scroll after pointerdown. A mouse press on
    // the face cannot pan it. For touch, remember movement even after snap-back.
    const start = press.current;
    if (event.type === "scroll" && (!start || (!start.mouse && scroller.scrollLeft !== start.left))) {
      lastScroll.current = performance.now();
      press.current = null;
    }
    const trail = trailRef.current?.offsetWidth ?? 0;
    const expanded = scroller.scrollLeft - rest0() > trail / 2;
    setOpen((current) => (current === expanded ? current : expanded));
  };

  React.useEffect(() => {
    if (!open) return;
    if (openRow && openRow !== handle.current) openRow.close();
    openRow = handle.current;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !scrollerRef.current?.contains(event.target)) close();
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
    setOpen(show);
    const scroller = scrollerRef.current;
    const max = scroller ? Math.max(0, scroller.scrollWidth - scroller.clientWidth) : 0;
    scrollToLeft(show ? Math.max(max, rest0() + (trailRef.current?.offsetWidth ?? 0)) : rest0(), true);
  };

  // A tap on a revealed row folds it back instead of opening the row; a pointer click that ends a swipe is swallowed.
  // Keyboard activation (detail === 0) is never the tail of a swipe, so a nearby programmatic scroll does not cancel it.
  const guardClick = (event: React.MouseEvent) => {
    press.current = null;
    if (event.target instanceof Element && event.target.closest(".hu-swipe-row-more")) return;
    if (open || (event.detail > 0 && performance.now() - lastScroll.current < 120)) {
      event.preventDefault();
      event.stopPropagation();
      if (open) close();
    }
  };

  const touchStart = (event: React.TouchEvent) => {
    if (gesture.current !== null || lock.current !== null) return;
    releaseScroll();
    if (!latest.current.swipeRight) return;
    gesture.current = event.changedTouches[0]?.identifier ?? null;
  };

  // Only the finger that started the swipe can end it, and a trigger locks the row until it has sprung back.
  const touchEnd = (event: React.TouchEvent) => {
    const id = gesture.current;
    if (id === null || !Array.from(event.changedTouches).some((touch) => touch.identifier === id)) return;
    gesture.current = null;
    setArmed(false);
    const scroller = scrollerRef.current;
    const action = latest.current.swipeRight;
    if (!scroller || !action || lock.current !== null) return;
    const pulled = latest.current.leadWidth - scroller.scrollLeft;
    if (pulled <= latest.current.threshold) return;
    lock.current = window.setTimeout(unlock, 600);
    action.onTrigger();
    scrollToLeft(latest.current.leadWidth, true);
  };

  // The system took the gesture away (a call, a palm): that is never a "done", the row just goes back to rest.
  const touchCancel = () => {
    if (gesture.current === null) return;
    gesture.current = null;
    setArmed(false);
    if (latest.current.swipeRight) scrollToLeft(latest.current.leadWidth, true);
  };

  React.useLayoutEffect(() => {
    if (!reduced || programmatic.current === null) return;
    const scroller = scrollerRef.current;
    if (scroller) scrollToLeft(open ? scroller.scrollWidth - scroller.clientWidth : rest0(), false);
  }, [reduced]);

  React.useEffect(
    () => () => {
      if (openRow === handle.current) openRow = null;
      releaseScroll();
      if (lock.current !== null) window.clearTimeout(lock.current);
    },
    [],
  );

  const direct = moreAction === "delete";
  const requestDelete = direct && !open;
  const TriggerIcon = requestDelete ? Trash2 : direct ? X : MoreHorizontal;
  const triggerLabel = requestDelete ? `删除 ${label}` : direct ? `收起 ${label} 的删除操作` : `${label}的操作`;

  return (
    <CollapsibleRow
      {...rest}
      className={variant === "marked" ? "hu-swipe-row hu-motion-highlight" : "hu-swipe-row"}
      data-swipe-variant={variant}
      data-selected={selected ? "" : undefined}
      data-more-action={moreAction}
      data-open={open ? "" : undefined}
      data-armed={swipeRight && armed ? "" : undefined}
      collapsing={collapsing}
      {...(onCollapsed && { onCollapsed })}
      data-testid={testId}
    >
      <div
        ref={scrollerRef}
        className="hu-swipe-row-scroller"
        style={swipeRight ? ({ "--hu-swipe-lead": `${leadWidth}px` } as React.CSSProperties) : undefined}
        onScroll={update}
        onScrollEnd={(event) => {
          update(event);
          releaseScroll();
        }}
        onWheelCapture={(event) => {
          if (event.deltaX) viewportWidth.current = event.currentTarget.clientWidth;
        }}
        onPointerDownCapture={(event) => {
          if (!event.isPrimary) return;
          viewportWidth.current = event.currentTarget.clientWidth;
          press.current = open ? null : { left: event.currentTarget.scrollLeft, mouse: event.pointerType === "mouse" };
          if (!open) lastScroll.current = -Infinity;
        }}
        onPointerCancelCapture={() => {
          press.current = null;
        }}
        onTouchStart={touchStart}
        onTouchEnd={touchEnd}
        onTouchCancel={touchCancel}
      >
        {swipeRight ? (
          <div className="hu-swipe-row-lead" aria-hidden="true">
            <Check size={16} aria-hidden />
            <span>{swipeRight.label}</span>
          </div>
        ) : null}
        <div className="hu-swipe-row-face" onClickCapture={guardClick}>
          <div className="hu-swipe-row-content">{children}</div>
          {onEdit && !open && (
            <IconButton
              icon={Pencil}
              rowAction="always"
              label={`编辑 ${label}`}
              onClick={onEdit}
              disabled={disabled}
              title={disabled ? disabledReason : undefined}
            />
          )}
          <button
            ref={moreRef}
            type="button"
            className="hu-swipe-row-more hu-icon-btn"
            aria-label={triggerLabel}
            title={requestDelete && disabled ? disabledReason : triggerLabel}
            aria-expanded={requestDelete ? undefined : open}
            disabled={requestDelete && disabled}
            onClick={requestDelete ? (event) => onDelete(event.currentTarget) : toggle}
          >
            <TriggerIcon size={16} aria-hidden />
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
          onClick={(event) =>
            onDelete(returnFocus === "trigger" ? (moreRef.current ?? event.currentTarget) : event.currentTarget)
          }
        >
          <Trash2 size={16} aria-hidden />
          <span className="hu-swipe-row-delete-label">删除</span>
          <span className="hu-swipe-row-delete-name">{label}</span>
        </button>
      </div>
    </CollapsibleRow>
  );
}
