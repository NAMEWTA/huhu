import { X } from "lucide-react";
import { useContext, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useCrossfadePaneActive } from "./CrossfadeSwitch.js";
import { NativeDialogActive } from "./host-ui.js";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";
import { IconButton } from "./ui.js";

export interface SlideDrawerProps {
  open: boolean;
  /** Close request from Esc, the backdrop, the close button, or another drawer that needs the screen. */
  onClose(): void;
  /** Runs once after the exit finished and the native dialog is closed. Hand focus to a destination here. */
  onClosed?(): void;
  title: string;
  description?: string;
  side?: "left" | "right";
  children: ReactNode;
  footer?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** While true every close path is ignored. */
  busy?: boolean;
  className?: string;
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

const offscreen = (side: "left" | "right") => `translateX(${side === "left" ? "-100%" : "100%"})`;
const isUnfocused = (active: Element | null, within: HTMLElement) => !active || active === document.body || active === document.documentElement || within.contains(active);

/**
 * A modal edge drawer on the native <dialog>: the browser owns the inert background, focus containment and Esc.
 * It slides in over the enter token and out over the exit token, and lands in the final state at once when
 * motion is reduced, including when the preference flips mid-flight.
 */
export function SlideDrawer({ open, onClose, onClosed, title, description, side = "left", children, footer, initialFocusRef, returnFocusRef, busy = false, className, testId, closeLabel = "关闭", keepMounted = false }: SlideDrawerProps) {
  const { reduced } = useMotionPolicy();
  const paneActive = useCrossfadePaneActive();
  const parentActive = useContext(NativeDialogActive);
  const active = paneActive && parentActive;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [present, setPresent] = useState(false);

  const latest = useRef({ onClose, onClosed, busy, side, reduced, initialFocusRef, returnFocusRef });
  useLayoutEffect(() => {
    latest.current = { onClose, onClosed, busy, side, reduced, initialFocusRef, returnFocusRef };
  });
  const run = useRef(0);
  const pendingFinish = useRef<(() => void) | null>(null);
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
      nativeOpen.delete(handle.current);
    },
  });
  const animation = useRef<Animation | null>(null);
  const invoker = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const token = ++run.current;
    animation.current?.cancel();
    animation.current = null;
    const play = (frames: Keyframe[], options: KeyframeAnimationOptions) => {
      if (latest.current.reduced || typeof dialog.animate !== "function") return null;
      const next = dialog.animate(frames, options);
      animation.current = next;
      return next;
    };

    pendingFinish.current = null;
    if (open && active) {
      dialog.removeAttribute("data-closing");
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
        invoker.current ??= latest.current.returnFocusRef?.current ?? (focused instanceof HTMLElement ? focused : null);
        dialog.showModal();
        nativeOpen.add(handle.current);
      }
      setPresent(true);
      (latest.current.initialFocusRef?.current ?? dialog.querySelector<HTMLElement>("[data-autofocus]"))?.focus({ preventScroll: true });
      play([{ transform: offscreen(latest.current.side) }, { transform: "none" }], { duration: MOTION_TOKENS.enter, easing: MOTION_TOKENS.easeOut });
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
      dialog.close();
      nativeOpen.delete(handle.current);
      dialog.removeAttribute("data-closing");
      setPresent(false);
      const target = latest.current.returnFocusRef?.current ?? invoker.current;
      if (active && target?.isConnected && !target.closest("[inert]") && isUnfocused(dialog.ownerDocument.activeElement, dialog)) target.focus({ preventScroll: true });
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
    const exit = play([{ transform: "none" }, { transform: offscreen(latest.current.side) }], { duration: MOTION_TOKENS.exit, easing: MOTION_TOKENS.easeInOut, fill: "forwards" });
    if (exit) void exit.finished.then(finish, () => undefined);
    else finish();
  }, [open, active]);

  // A preference change in flight must not leave the drawer half-way.
  useLayoutEffect(() => {
    if (reduced) animation.current?.finish();
  }, [reduced]);

  useLayoutEffect(
    () => () => {
      openDrawers.delete(handle.current);
      nativeOpen.delete(handle.current);
      run.current++;
      const dialog = dialogRef.current;
      if (dialog?.open) dialog.close();
    },
    [],
  );

  const pointerStartedOutside = useRef(false);
  const outside = (event: { clientX: number; clientY: number }, dialog: HTMLDialogElement) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  };

  if (!open && !present && !keepMounted) return null;
  return (
    <dialog
      ref={dialogRef}
      className={`hu-slide-drawer${className ? ` ${className}` : ""}`}
      data-side={side}
      data-testid={testId}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      aria-busy={busy || undefined}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        handle.current.requestClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) event.preventDefault();
      }}
      onPointerDown={(event) => {
        pointerStartedOutside.current = event.target === event.currentTarget && outside(event, event.currentTarget);
      }}
      onPointerUp={(event) => {
        const started = pointerStartedOutside.current;
        pointerStartedOutside.current = false;
        if (started && event.target === event.currentTarget && outside(event, event.currentTarget)) handle.current.requestClose();
      }}
    >
      <NativeDialogActive.Provider value={active && open && present}>
        <header className="hu-slide-drawer-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          <IconButton icon={X} label={closeLabel} disabled={busy} onClick={() => handle.current.requestClose()} />
        </header>
        <div className="hu-slide-drawer-body">{children}</div>
        {footer ? <footer className="hu-slide-drawer-footer">{footer}</footer> : null}
      </NativeDialogActive.Provider>
    </dialog>
  );
}
