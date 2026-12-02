import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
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
}

interface DrawerHandle {
  requestClose(): void;
}

/** Only one drawer owns the screen: opening a drawer asks every other open one to close. */
const openDrawers = new Set<DrawerHandle>();

const offscreen = (side: "left" | "right") => `translateX(${side === "left" ? "-100%" : "100%"})`;
const isUnfocused = (active: Element | null, within: HTMLElement) => !active || active === document.body || active === document.documentElement || within.contains(active);

/**
 * A modal edge drawer on the native <dialog>: the browser owns the inert background, focus containment and Esc.
 * It slides in over the enter token and out over the exit token, and lands in the final state at once when
 * motion is reduced, including when the preference flips mid-flight.
 */
export function SlideDrawer({ open, onClose, onClosed, title, description, side = "left", children, footer, initialFocusRef, returnFocusRef, busy = false, className, testId, closeLabel = "关闭" }: SlideDrawerProps) {
  const { reduced } = useMotionPolicy();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);

  const latest = useRef({ onClose, onClosed, busy, side, reduced, initialFocusRef, returnFocusRef });
  useLayoutEffect(() => {
    latest.current = { onClose, onClosed, busy, side, reduced, initialFocusRef, returnFocusRef };
  });
  const handle = useRef<DrawerHandle>({
    requestClose() {
      if (!latest.current.busy) latest.current.onClose();
    },
  });
  const run = useRef(0);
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

    if (open) {
      dialog.removeAttribute("data-closing");
      for (const other of openDrawers) if (other !== handle.current) other.requestClose();
      openDrawers.add(handle.current);
      if (!dialog.open) {
        const active = dialog.ownerDocument.activeElement;
        invoker.current = latest.current.returnFocusRef?.current ?? (active instanceof HTMLElement ? active : null);
        dialog.showModal();
      }
      (latest.current.initialFocusRef?.current ?? dialog.querySelector<HTMLElement>("[data-autofocus]"))?.focus({ preventScroll: true });
      play([{ transform: offscreen(latest.current.side) }, { transform: "none" }], { duration: MOTION_TOKENS.enter, easing: MOTION_TOKENS.easeOut });
      return;
    }

    openDrawers.delete(handle.current);
    if (!dialog.open) {
      setPresent(false);
      return;
    }
    const finish = () => {
      if (token !== run.current) return;
      animation.current = null;
      dialog.close();
      dialog.removeAttribute("data-closing");
      setPresent(false);
      const target = latest.current.returnFocusRef?.current ?? invoker.current;
      if (target?.isConnected && !target.closest("[inert]") && isUnfocused(dialog.ownerDocument.activeElement, dialog)) target.focus({ preventScroll: true });
      latest.current.onClosed?.();
    };
    dialog.setAttribute("data-closing", "");
    const exit = play([{ transform: "none" }, { transform: offscreen(latest.current.side) }], { duration: MOTION_TOKENS.exit, easing: MOTION_TOKENS.easeInOut, fill: "forwards" });
    if (exit) void exit.finished.then(finish, () => undefined);
    else finish();
  }, [open]);

  // A preference change in flight must not leave the drawer half-way.
  useLayoutEffect(() => {
    if (reduced) animation.current?.finish();
  }, [reduced]);

  useLayoutEffect(
    () => () => {
      openDrawers.delete(handle.current);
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

  if (!open && !present) return null;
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
      <header className="hu-slide-drawer-head">
        <div>
          <h2 id={titleId}>{title}</h2>
          {description ? <p id={descriptionId}>{description}</p> : null}
        </div>
        <IconButton icon={X} label={closeLabel} disabled={busy} onClick={() => handle.current.requestClose()} />
      </header>
      <div className="hu-slide-drawer-body">{children}</div>
      {footer ? <footer className="hu-slide-drawer-footer">{footer}</footer> : null}
    </dialog>
  );
}
