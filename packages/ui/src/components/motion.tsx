import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Presence } from "@radix-ui/react-presence";
import { X } from "lucide-react";
import { APPEARANCE_CHANGED, appearanceController, resolveMotionPreference, type MotionPolicy, type MotionPreference } from "../theme.js";

export const MOTION_TOKENS = Object.freeze({
  instant: 0,
  fast: 120,
  exit: 140,
  enter: 180,
  peer: 200,
  move: 240,
  settle: 280,
  reducedFade: 80,
  stagger: 25,
  maximumStaggerItems: 5,
  easeOut: "cubic-bezier(0.16, 1, 0.3, 1)",
  easeExit: "cubic-bezier(0.32, 0, 0.67, 0)",
  easeInOut: "cubic-bezier(0.65, 0, 0.35, 1)",
  easeSpringSnappy: "linear(0, 0.012 1%, 0.048 2.3%, 0.19 5.3%, 0.562 12.6%, 0.768 18%, 0.903 23.6%, 0.976 29.4%, 1.01 35.8%, 1.015 41.2%, 1.008 49.4%, 1.002 60%, 1 78%, 1)",
  easeSpringSmooth: "linear(0, 0.009 1%, 0.036 2.2%, 0.145 5.2%, 0.45 12.5%, 0.68 19%, 0.835 26%, 0.928 34%, 0.974 44%, 0.993 56%, 0.999 72%, 1)",
  easeSpringSettle: "linear(0, 0.014 1%, 0.056 2.2%, 0.22 5.2%, 0.64 12.5%, 0.89 18.8%, 1.008 25.4%, 1.03 31.8%, 1.018 40.2%, 1.004 51.5%, 0.999 66%, 1)",
});

export function springEasing(curve: "snappy" | "smooth" | "settle"): string {
  if (typeof CSS === "undefined" || !CSS.supports?.("animation-timing-function", "linear(0, 1)")) return MOTION_TOKENS.easeOut;
  return { snappy: MOTION_TOKENS.easeSpringSnappy, smooth: MOTION_TOKENS.easeSpringSmooth, settle: MOTION_TOKENS.easeSpringSettle }[curve];
}

const MotionContext = React.createContext<MotionPolicy | null>(null);
const serverMotionPolicy = resolveMotionPreference("system", true);

function subscribeToAppearance(notify: () => void) {
  window.addEventListener(APPEARANCE_CHANGED, notify);
  return () => window.removeEventListener(APPEARANCE_CHANGED, notify);
}

function readAppearanceMotion() {
  return appearanceController().getMotionPolicy();
}

function subscribeToNothing() {
  return () => {};
}

function readServerMotion() {
  return serverMotionPolicy;
}

function useAppearanceMotion(enabled: boolean) {
  return React.useSyncExternalStore(enabled ? subscribeToAppearance : subscribeToNothing, enabled ? readAppearanceMotion : readServerMotion, readServerMotion);
}

export function MotionProvider({ preference, children }: React.PropsWithChildren<{ preference?: MotionPreference }>) {
  const appearance = useAppearanceMotion(true);
  const policy = React.useMemo(() => (preference === undefined ? appearance : resolveMotionPreference(preference, appearance.systemReduced)), [preference, appearance]);
  return <MotionContext.Provider value={policy}>{children}</MotionContext.Provider>;
}

export function useMotionPolicy(): MotionPolicy {
  const policy = React.useContext(MotionContext);
  const appearance = useAppearanceMotion(policy === null);
  return policy ?? appearance;
}

/**
 * Preserve the last committed payload while a controlled overlay closes.
 * This never defers an application mutation or writes a ref during render.
 * The host itself must remain mounted; `open && <Dialog />` prevents exits.
 */
export function useRetainedValue<T>(value: T | null | undefined): T | null {
  const previous = React.useRef<T | null>(null);
  React.useLayoutEffect(() => {
    if (value !== null && value !== undefined) previous.current = value;
  }, [value]);
  return value ?? previous.current;
}

/** Mature lifecycle implementation, exported without a second presence engine. */
export const MotionPresence = Presence;

export interface MotionSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  present: boolean;
  variant?: "page" | "panel" | "menu";
}

export const MotionSurface = React.forwardRef<HTMLDivElement, MotionSurfaceProps>(function MotionSurface({ present, variant = "page", className = "", children, ...props }, ref) {
  const { reduced } = useMotionPolicy();
  // CSS animation cancellation alone is not a reliable completion signal when
  // the OS preference changes during an exit. End visual presence directly.
  if (reduced && !present) return null;
  return (
    <Presence present={present}>
      <div {...props} ref={ref} className={`hu-motion-surface hu-motion-${variant} ${className}`} data-state={present ? "open" : "closed"} data-motion-surface={variant} aria-hidden={present ? undefined : true} inert={!present}>
        {children}
      </div>
    </Presence>
  );
});

export interface MotionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
  variant?: "dialog" | "drawer";
  className?: string;
  contentClassName?: string;
  closeLabel?: string;
  busy?: boolean;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

/**
 * Radix owns modal layering, Escape, focus trapping, scroll lock and presence.
 * huhu owns typography, motion tokens, close policy and explicit focus targets.
 */
export function MotionDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide = false,
  variant = "dialog",
  className = "",
  contentClassName = "",
  closeLabel = "关闭对话框",
  busy = false,
  initialFocusRef,
  returnFocusRef,
}: MotionDialogProps) {
  const { reduced } = useMotionPolicy();
  const contentRef = React.useRef<HTMLDivElement>(null);
  const capturedFocus = React.useRef<HTMLElement | null>(null);
  const previouslyOpen = React.useRef(open);

  const focusFirstField = React.useCallback(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && !contentRef.current?.contains(active)) {
      capturedFocus.current = active;
    }
    const firstField = contentRef.current?.querySelector<HTMLElement>('input:not([type="hidden"]):not([disabled]),textarea:not([disabled]),select:not([disabled])');
    const target = initialFocusRef?.current ?? firstField;
    target?.focus({ preventScroll: true });
    return Boolean(target);
  }, [initialFocusRef]);

  const restoreFocus = React.useCallback(() => {
    const requestedTarget = returnFocusRef?.current ?? capturedFocus.current;
    const canFocus = (element: HTMLElement | null | undefined) => Boolean(element?.isConnected && !element.closest("[inert]") && !element.matches(":disabled"));
    const target = canFocus(requestedTarget) ? requestedTarget : document.querySelector<HTMLElement>("[data-default-focus]");
    const active = document.activeElement;
    const currentOwnsFocus = !active || active === document.body || active === document.documentElement || Boolean(contentRef.current?.contains(active));
    // A user may have focused a new dialog or another control during an exit.
    // The departing dialog must never steal that focus back.
    if (currentOwnsFocus && target && canFocus(target)) {
      target.focus({ preventScroll: true });
    }
  }, [returnFocusRef]);

  React.useLayoutEffect(() => {
    const changed = previouslyOpen.current !== open;
    previouslyOpen.current = open;
    if (!changed) return;
    if (!open) {
      restoreFocus();
      return;
    }
    // Presence may reuse the still-mounted FocusScope when an exit is interrupted.
    // Its mount autofocus does not run again, so reentry needs an explicit target.
    const content = contentRef.current;
    if (content && !content.contains(document.activeElement) && !focusFirstField()) {
      const firstButton = content.querySelector<HTMLElement>("button:not([disabled])");
      (firstButton ?? content).focus({ preventScroll: true });
    }
  }, [open, restoreFocus, focusFirstField]);

  const showPortal = open || !reduced;
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && busy) return;
        onOpenChange(nextOpen);
      }}
    >
      {showPortal && (
        <Dialog.Portal>
          <Dialog.Overlay className={`hu-modal-backdrop hu-dialog-overlay ${className}`} data-variant={variant}>
            <Dialog.Content
              {...(description ? {} : { "aria-describedby": undefined })}
              ref={contentRef}
              className={`hu-modal hu-dialog-content hu-dialog-${variant} ${wide ? "hu-modal-wide" : ""} ${contentClassName}`}
              aria-busy={busy || undefined}
              data-ui-busy={busy ? "true" : undefined}
              inert={!open}
              onEscapeKeyDown={(event) => {
                if (busy) event.preventDefault();
              }}
              onInteractOutside={(event) => {
                if (busy) event.preventDefault();
              }}
              onOpenAutoFocus={(event) => {
                if (focusFirstField()) event.preventDefault();
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                restoreFocus();
              }}
            >
              <div className="hu-modal-head">
                <div>
                  <Dialog.Title asChild>
                    <h2>{title}</h2>
                  </Dialog.Title>
                  {description && (
                    <Dialog.Description asChild>
                      <p>{description}</p>
                    </Dialog.Description>
                  )}
                </div>
                <Dialog.Close asChild>
                  <button type="button" className="hu-icon-btn" aria-label={closeLabel} title={closeLabel} disabled={busy}>
                    <X size={17} aria-hidden="true" />
                  </button>
                </Dialog.Close>
              </div>
              {children}
            </Dialog.Content>
          </Dialog.Overlay>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}
