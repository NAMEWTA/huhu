import { X } from "lucide-react";
import {
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import { useCrossfadePaneActive } from "./CrossfadeSwitch.js";
import { NativeDialogActive, restoreOverlayFocus } from "./host-ui.js";
import { MOTION_TOKENS, springEasing, useHorizontalSwipe, useMotionPolicy } from "./motion.js";
import { IconButton } from "./ui.js";
import { TopDrawerGrip, topDrawerOrigin } from "./TopDrawerGrip.js";

export interface SlideDrawerProps {
  open: boolean;
  /** Close request from Esc, the backdrop, the close button, or another drawer that needs the screen. */
  onClose(): void;
  /** Runs once after the exit finished and the native dialog is closed. Hand focus to a destination here. */
  onClosed?(): void;
  title: string;
  description?: string;
  /** The top surface opens from its compact trigger, centered over the workspace. */
  side?: "left" | "right" | "top";
  /** Shared presentation and focus behavior for workbench and module navigation. */
  variant?: "navigation" | "sidebar" | "panel";
  touchTargets?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** While true every close path is ignored. */
  busy?: boolean;
  panelWidth?: number;
  testId?: string;
  closeLabel?: string;
  /** Keep session-backed content mounted in the closed native dialog. */
  keepMounted?: boolean;
}

interface DrawerHandle {
  /** Asks the owner to close (ignored while busy). */
  requestClose(): void;
  isBusy(): boolean;
  /** Ends any exit in flight and closes the native dialog right now. */
  closeNow(): void;
}

/** Drawers whose owner wants them open: opening another one asks each of these to close. */
const openDrawers = new Set<DrawerHandle>();
/**
 * Drawers whose native modal is actually open. At most one may be: a drawer waits for no animation to take the
 * screen, and refuses to open at all while the one in front is busy.
 */
const nativeOpen = new Set<DrawerHandle>();

const navigationQuery = "(max-width: 820px)";
const navigationMedia = () => (typeof window === "undefined" ? undefined : window.matchMedia?.(navigationQuery));
const isNarrowNavigation = () => navigationMedia()?.matches ?? false;

export function useNarrowNavigation(): boolean {
  return useSyncExternalStore(subscribeToNavigationWidth, isNarrowNavigation, () => false);
}

function subscribeToNavigationWidth(onChange: () => void) {
  const media = navigationMedia();
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

function observeDrawerBounds(dialog: HTMLDialogElement) {
  const doc = dialog.ownerDocument;
  const win = doc.defaultView;
  const viewport = win?.visualViewport;
  // Only the desktop host marks its title bar with a platform. Its height
  // includes the native overlay and may grow with density or window zoom.
  const titlebar = (dialog.closest(".hu-app") ?? doc).querySelector<HTMLElement>(".hu-app > header[data-platform]");
  const measure = () => {
    if (titlebar) {
      const bottom = titlebar.getBoundingClientRect().bottom;
      const height =
        bottom > 0
          ? `${Math.ceil(bottom)}px`
          : getComputedStyle(titlebar).getPropertyValue("--shell-window-height").trim() || "40px";
      dialog.style.setProperty("--hu-drawer-chrome", height);
    }
    if (viewport) {
      dialog.style.setProperty("--hu-drawer-viewport-top", `${viewport.offsetTop}px`);
      dialog.style.setProperty("--hu-drawer-viewport-bottom", `${viewport.offsetTop + viewport.height}px`);
    }
  };
  measure();
  const observer = titlebar && typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
  if (titlebar) observer?.observe(titlebar, { box: "border-box" });
  win?.addEventListener("resize", measure);
  viewport?.addEventListener("resize", measure);
  viewport?.addEventListener("scroll", measure);
  return () => {
    observer?.disconnect();
    win?.removeEventListener("resize", measure);
    viewport?.removeEventListener("resize", measure);
    viewport?.removeEventListener("scroll", measure);
  };
}

const isUnfocused = (active: Element | null, within: HTMLElement) =>
  !active || active === document.body || active === document.documentElement || within.contains(active);
const tabStops = 'button, a[href], input:not([type="hidden"]), select, textarea, [tabindex], [contenteditable="true"]';

/**
 * A modal edge drawer on the native <dialog>: the browser owns the inert background, focus containment and Esc.
 * It slides in over the enter token and out over the exit token, and lands in the final state at once when
 * motion is reduced, including when the preference flips mid-flight.
 */
export function SlideDrawer({
  open,
  onClose,
  onClosed,
  title,
  description,
  side = "left",
  variant,
  touchTargets,
  children,
  footer,
  initialFocusRef,
  returnFocusRef,
  busy = false,
  panelWidth,
  testId,
  closeLabel = "关闭",
  keepMounted = false,
}: SlideDrawerProps) {
  const { reduced } = useMotionPolicy();
  const paneActive = useCrossfadePaneActive();
  const parentActive = useContext(NativeDialogActive);
  const active = paneActive && parentActive;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [present, setPresent] = useState(false);
  const visible = (open && active) || present;
  useLayoutEffect(() => {
    if (visible && dialogRef.current) return observeDrawerBounds(dialogRef.current);
  }, [visible]);

  const latest = useRef({ onClose, onClosed, busy, side, reduced, initialFocusRef, returnFocusRef, variant });
  useLayoutEffect(() => {
    latest.current = { onClose, onClosed, busy, side, reduced, initialFocusRef, returnFocusRef, variant };
  });
  const run = useRef(0);
  const pendingFinish = useRef<(() => void) | null>(null);
  const animation = useRef<Animation | null>(null);
  const invoker = useRef<HTMLElement | null>(null);
  const pointerStartedOutside = useRef(false);
  const dragged = useRef(false);
  const handle = useRef<DrawerHandle>({
    requestClose() {
      if (!latest.current.busy) latest.current.onClose();
    },
    isBusy: () => latest.current.busy,
    closeNow() {
      const dialog = dialogRef.current;
      if (!dialog?.open) return;
      if (pendingFinish.current) {
        pendingFinish.current();
        return;
      }
      run.current++;
      animation.current?.cancel();
      animation.current = null;
      dialog.close();
      dialog.removeAttribute("data-closing");
      nativeOpen.delete(handle.current);
    },
  });

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const token = ++run.current;
    const right = latest.current.side === "right";
    const top = latest.current.side === "top";
    // Reveal the surface without stretching the text. Sample the mask as well as the
    // translation so Esc during expansion reverses from the current frame.
    const edge = () =>
      top
        ? topDrawerOrigin(dialog, latest.current.returnFocusRef?.current ?? invoker.current)
        : right
          ? { transform: "translateX(20px)", opacity: 0 }
          : { transform: "translateX(-100%)" };
    const rest = top
      ? { clipPath: "inset(0 round 26px)", transform: "none", opacity: 1 }
      : right
        ? { transform: "none", opacity: 1 }
        : { transform: "none" };
    const sampled = dragged.current || animation.current?.playState === "running" ? getComputedStyle(dialog) : null;
    const interrupted = sampled
      ? { transform: sampled.transform, opacity: sampled.opacity, ...(top && { clipPath: sampled.clipPath }) }
      : null;
    dragged.current = false;
    dialog.style.removeProperty("transform");
    dialog.removeAttribute("data-dragging");
    animation.current?.cancel();
    animation.current = null;
    pointerStartedOutside.current = false;
    const play = (frames: Keyframe[], options: KeyframeAnimationOptions) => {
      if (latest.current.reduced || typeof dialog.animate !== "function") return null;
      const next = dialog.animate(frames, options);
      animation.current = next;
      return next;
    };

    pendingFinish.current = null;
    if (open && active) {
      dialog.removeAttribute("data-closing");
      dialog.removeAttribute("inert");
      for (const other of openDrawers) if (other !== handle.current) other.requestClose();
      const others = [...nativeOpen].filter((other) => other !== handle.current);
      // The one in front is mid-write: it cannot be closed, so this one does not open. The owner is told to close it.
      if (!dialog.open && others.some((other) => other.isBusy())) {
        latest.current.onClose();
        return;
      }
      openDrawers.add(handle.current);
      for (const other of others) other.closeNow();
      if (!dialog.open) {
        const focused = dialog.ownerDocument.activeElement;
        invoker.current ??= focused instanceof HTMLElement ? focused : null;
        dialog.showModal();
        nativeOpen.add(handle.current);
      }
      setPresent(true);
      const target = latest.current.initialFocusRef?.current ?? dialog.querySelector<HTMLElement>("[data-autofocus]");
      if (target && dialog.contains(target) && !target.closest("[hidden], [inert], :disabled")) {
        target.focus({ preventScroll: true });
        target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }
      play([interrupted ?? edge(), rest], {
        duration: top
          ? MOTION_TOKENS.settle
          : latest.current.variant === "navigation"
            ? MOTION_TOKENS.move
            : MOTION_TOKENS.enter,
        easing: springEasing("smooth"),
      });
      return;
    }

    openDrawers.delete(handle.current);
    if (!dialog.open) {
      setPresent(false);
      if (!open) invoker.current = null;
      return;
    }
    const finish = () => {
      if (token !== run.current || pendingFinish.current !== finish) return;
      pendingFinish.current = null;
      animation.current?.cancel();
      animation.current = null;
      const restoreFocus = active && isUnfocused(dialog.ownerDocument.activeElement, dialog);
      dialog.close();
      nativeOpen.delete(handle.current);
      dialog.removeAttribute("data-closing");
      dialog.removeAttribute("inert");
      setPresent(false);
      const target = latest.current.returnFocusRef?.current ?? invoker.current;
      if (restoreFocus) restoreOverlayFocus(target, () => invoker.current);
      if (!open) {
        invoker.current = null;
        latest.current.onClosed?.();
      }
    };
    pendingFinish.current = finish;
    if (!active) {
      finish();
      return;
    }
    dialog.setAttribute("data-closing", "");
    dialog.setAttribute("inert", "");
    const exit = play([interrupted ?? rest, edge()], {
      duration: latest.current.variant === "navigation" ? MOTION_TOKENS.peer : MOTION_TOKENS.exit,
      easing: MOTION_TOKENS.easeExit,
      fill: "forwards",
    });
    if (exit) void exit.finished.then(finish, () => undefined);
    else finish();
  }, [open, active]);

  // A preference change in flight must not leave the drawer half-way.
  useLayoutEffect(() => {
    if (!reduced) return;
    if (pendingFinish.current) pendingFinish.current();
    else animation.current?.cancel();
    const dialog = dialogRef.current;
    dialog?.style.removeProperty("transform");
    dialog?.removeAttribute("data-dragging");
    dragged.current = false;
  }, [reduced]);

  useLayoutEffect(
    () => () => {
      openDrawers.delete(handle.current);
      nativeOpen.delete(handle.current);
      run.current++;
      pendingFinish.current = null;
      animation.current?.cancel();
      animation.current = null;
      const dialog = dialogRef.current;
      if (dialog?.open) dialog.close();
    },
    [],
  );

  const outside = (event: { clientX: number; clientY: number }, element: HTMLElement) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  };

  const settleDrag = (dismiss: boolean) => {
    const dialog = dialogRef.current;
    if (dialog && dragged.current) {
      const transform = getComputedStyle(dialog).transform;
      dragged.current = false;
      dialog.style.removeProperty("transform");
      dialog.removeAttribute("data-dragging");
      if (!reduced && typeof dialog.animate === "function")
        animation.current = dialog.animate([{ transform }, { transform: "none" }], {
          duration: MOTION_TOKENS.settle,
          easing: springEasing("settle"),
        });
    }
    if (dismiss) handle.current.requestClose();
  };
  const swipe = useHorizontalSwipe({
    enabled: open && active && !busy && side !== "top",
    direction: side === "left" ? -1 : 1,
    canStart: (event) => {
      if (outside(event, event.currentTarget)) return false;
      if (!(event.target instanceof Element)) return true;
      if (event.target.closest("dialog") !== event.currentTarget) return false;
      // Let an overflowing week own the entire pan, including at its first and last columns.
      const calendar = event.target.closest(".hu-calendar-scroll");
      return !calendar || calendar.scrollWidth <= calendar.clientWidth;
    },
    onMove(distance) {
      const dialog = dialogRef.current;
      if (!dialog || reduced) return;
      animation.current?.cancel();
      animation.current = null;
      dragged.current = true;
      dialog.setAttribute("data-dragging", "");
      dialog.style.transform = `translateX(${(side === "left" ? -1 : 1) * distance}px)`;
    },
    onEnd: settleDrag,
  });

  if (!open && !present && !keepMounted) return null;
  return (
    <dialog
      ref={dialogRef}
      className="hu-slide-drawer"
      style={variant === "panel" ? { width: panelWidth } : undefined}
      data-side={side}
      data-variant={variant}
      data-testid={testId}
      {...{ closedby: "any" }}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      aria-busy={busy || undefined}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (open) handle.current.requestClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229))
          event.preventDefault();
        if (
          variant !== "navigation" ||
          event.key !== "Tab" ||
          event.defaultPrevented ||
          (event.target instanceof Element && event.target.closest("dialog") !== event.currentTarget)
        )
          return;
        // The native modal blocks the page. Wrap its edges so Tab also stays out of the browser chrome.
        const stops = [...event.currentTarget.querySelectorAll<HTMLElement>(tabStops)].filter(
          (element) =>
            element.tabIndex >= 0 &&
            !element.matches(":disabled") &&
            !element.closest("[inert]") &&
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility === "visible",
        );
        const first = stops[0];
        const last = stops.at(-1);
        if (event.shiftKey ? event.target === first : event.target === last) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }}
      onPointerDown={(event) => {
        swipe.onPointerDown(event);
        if ("closedBy" in event.currentTarget) return;
        pointerStartedOutside.current = event.target === event.currentTarget && outside(event, event.currentTarget);
      }}
      onPointerMove={swipe.onPointerMove}
      onPointerUp={(event) => {
        swipe.onPointerUp(event);
        if ("closedBy" in event.currentTarget) return;
        const started = pointerStartedOutside.current;
        pointerStartedOutside.current = false;
        if (open && started && event.target === event.currentTarget && outside(event, event.currentTarget))
          handle.current.requestClose();
      }}
      onPointerCancel={(event) => {
        swipe.onPointerCancel(event);
        pointerStartedOutside.current = false;
      }}
      onLostPointerCapture={swipe.onLostPointerCapture}
      onClickCapture={swipe.onClickCapture}
    >
      <NativeDialogActive.Provider value={active && open && present}>
        <header className="hu-slide-drawer-head" data-control-toolbar={variant === "navigation" || undefined}>
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          <IconButton icon={X} label={closeLabel} disabled={busy} onClick={() => handle.current.requestClose()} />
        </header>
        <div className="hu-slide-drawer-body" data-touch-targets={touchTargets || undefined}>
          {children}
        </div>
        {footer ? <footer className="hu-slide-drawer-footer">{footer}</footer> : null}
        {side === "top" ? (
          <TopDrawerGrip
            enabled={open && active && !busy}
            onMove={(up) => {
              const dialog = dialogRef.current;
              if (!dialog || reduced) return;
              animation.current?.cancel();
              animation.current = null;
              dragged.current = true;
              dialog.setAttribute("data-dragging", "");
              dialog.style.transform = "translateY(" + -up + "px)";
            }}
            onEnd={settleDrag}
          />
        ) : null}
      </NativeDialogActive.Provider>
    </dialog>
  );
}
