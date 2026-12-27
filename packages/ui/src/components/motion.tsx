import * as React from "react";
import { subscribeToAppearance } from "./use-appearance.js";
import { appearanceController, resolveMotionPreference, type MotionPolicy, type MotionPreference } from "../theme.js";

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
  easeSpringSnappy:
    "linear(0, 0.012 1%, 0.048 2.3%, 0.19 5.3%, 0.562 12.6%, 0.768 18%, 0.903 23.6%, 0.976 29.4%, 1.01 35.8%, 1.015 41.2%, 1.008 49.4%, 1.002 60%, 1 78%, 1)",
  easeSpringSmooth:
    "linear(0, 0.009 1%, 0.036 2.2%, 0.145 5.2%, 0.45 12.5%, 0.68 19%, 0.835 26%, 0.928 34%, 0.974 44%, 0.993 56%, 0.999 72%, 1)",
  easeSpringSettle:
    "linear(0, 0.014 1%, 0.056 2.2%, 0.22 5.2%, 0.64 12.5%, 0.89 18.8%, 1.008 25.4%, 1.03 31.8%, 1.018 40.2%, 1.004 51.5%, 0.999 66%, 1)",
});

/** Slide the active marker between nearby rows, fading in for distant jumps. */
export function moveSelectionMarker(mark: HTMLElement, delta: number, nearby: boolean) {
  const offset = nearby ? delta : Math.sign(delta) * 6;
  return mark.animate(
    [
      { transform: `translateY(${offset}px)`, opacity: nearby ? 1 : 0.35 },
      { transform: "none", opacity: 1 },
    ],
    { duration: nearby ? MOTION_TOKENS.move : MOTION_TOKENS.enter, easing: MOTION_TOKENS.easeOut },
  );
}

/** The lock icon shackle moves only after the owner confirms a state change. */
export function animateLockShackle(shackle: SVGPathElement, locked: boolean) {
  const lifted = { transform: "translateY(-2px) rotate(-25deg)" };
  const rest = { transform: "none" };
  return shackle.animate(locked ? [lifted, rest] : [rest, lifted, rest], {
    duration: locked ? MOTION_TOKENS.enter : MOTION_TOKENS.move,
    easing: MOTION_TOKENS.easeOut,
  });
}

export function springEasing(curve: "snappy" | "smooth" | "settle"): string {
  if (typeof CSS === "undefined" || !CSS.supports?.("animation-timing-function", "linear(0, 1)"))
    return MOTION_TOKENS.easeOut;
  return {
    snappy: MOTION_TOKENS.easeSpringSnappy,
    smooth: MOTION_TOKENS.easeSpringSmooth,
    settle: MOTION_TOKENS.easeSpringSettle,
  }[curve];
}

const MotionContext = React.createContext<MotionPolicy | null>(null);
const serverMotionPolicy = resolveMotionPreference("system", true);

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
  return React.useSyncExternalStore(
    enabled ? subscribeToAppearance : subscribeToNothing,
    enabled ? readAppearanceMotion : readServerMotion,
    readServerMotion,
  );
}

export function MotionProvider({ preference, children }: React.PropsWithChildren<{ preference?: MotionPreference }>) {
  const appearance = useAppearanceMotion(true);
  const policy = React.useMemo(
    () => (preference === undefined ? appearance : resolveMotionPreference(preference, appearance.systemReduced)),
    [preference, appearance],
  );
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

type HorizontalSwipeOptions = {
  enabled: boolean;
  direction: 1 | -1;
  canStart?(event: React.PointerEvent<HTMLElement>): boolean;
  onMove(distance: number, width: number): void;
  onEnd(dismiss: boolean): void;
};

/** Locks a touch gesture only after horizontal intent is clear. Vertical scrolling stays native. */
export function useHorizontalSwipe({ enabled, direction, canStart, onMove, onEnd }: HorizontalSwipeOptions) {
  const gesture = React.useRef<{
    id: number;
    x: number;
    y: number;
    width: number;
    distance: number;
    time: number;
    velocity: number;
    captured: boolean;
  } | null>(null);
  const suppressClick = React.useRef(false);
  React.useLayoutEffect(() => {
    if (enabled) return;
    const current = gesture.current;
    gesture.current = null;
    if (current?.captured) onEnd(false);
  }, [enabled]);
  const cancel = (event: React.PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    if (!current || event.pointerId !== current.id) return;
    gesture.current = null;
    if (current.captured) onEnd(false);
  };

  return {
    onPointerDown(event: React.PointerEvent<HTMLElement>) {
      if (gesture.current) return;
      suppressClick.current = false;
      if (!enabled || event.pointerType !== "touch" || !event.isPrimary || canStart?.(event) === false) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]'))
        return;
      gesture.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        width: event.currentTarget.getBoundingClientRect().width,
        distance: 0,
        time: event.timeStamp,
        velocity: 0,
        captured: false,
      };
    },
    onPointerMove(event: React.PointerEvent<HTMLElement>) {
      const current = gesture.current;
      if (!enabled || !current || event.pointerId !== current.id) return;
      const distance = (event.clientX - current.x) * direction;
      if (!current.captured) {
        const vertical = Math.abs(event.clientY - current.y);
        if ((vertical > 8 && vertical > Math.abs(distance)) || distance < -8) {
          gesture.current = null;
          return;
        }
        if (distance <= 8 || distance < vertical) return;
        current.captured = true;
        suppressClick.current = true;
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }
      const moved = Math.max(0, Math.min(current.width, distance));
      current.velocity = (moved - current.distance) / Math.max(1, event.timeStamp - current.time);
      current.distance = moved;
      current.time = event.timeStamp;
      onMove(moved, current.width);
    },
    onPointerUp(event: React.PointerEvent<HTMLElement>) {
      const current = gesture.current;
      if (!current || event.pointerId !== current.id) return;
      gesture.current = null;
      if (!current.captured) return;
      const fast = event.timeStamp - current.time < 100 && current.velocity > 0.45 && current.distance >= 24;
      onEnd(enabled && (current.distance >= Math.min(120, current.width * 0.35) || fast));
    },
    onPointerCancel: cancel,
    onLostPointerCapture(event: React.PointerEvent<HTMLElement>) {
      // Touch starts with capture on the descendant. Its loss bubbles when the pane takes capture.
      if (event.target === event.currentTarget) cancel(event);
    },
    onClickCapture(event: React.MouseEvent<HTMLElement>) {
      if (!suppressClick.current || event.detail === 0) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
