import { useLayoutEffect, useRef, type PointerEvent } from "react";

/** Only this supplementary handle owns vertical gestures; body and header keep native scroll and keyboard access. */
export function TopDrawerGrip({
  enabled,
  onMove,
  onEnd,
}: {
  enabled: boolean;
  onMove: (up: number) => void;
  onEnd: (dismiss: boolean) => void;
}) {
  const drag = useRef<{ id: number; x: number; y: number; up: number } | null>(null);
  useLayoutEffect(() => {
    if (!enabled && drag.current) {
      drag.current = null;
      onEnd(false);
    }
  }, [enabled, onEnd]);
  const finish = (e: PointerEvent<HTMLDivElement>, released: boolean) => {
    const current = drag.current;
    if (!current || current.id !== e.pointerId) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    const up = current.y - e.clientY;
    onEnd(enabled && released && current.up >= 54 && up >= 54 && up > Math.abs(e.clientX - current.x));
  };
  return (
    <div
      className="hu-island-grip"
      data-top-drag-handle=""
      aria-hidden="true"
      onPointerDown={(e) => {
        if (!enabled || drag.current || !e.isPrimary || e.button !== 0) return;
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          return;
        }
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, up: 0 };
      }}
      onPointerMove={(e) => {
        const current = drag.current;
        if (!enabled || !current || e.pointerId !== current.id) return;
        const up = Math.max(0, current.y - e.clientY);
        const across = Math.abs(e.clientX - current.x);
        if (Math.max(across, Math.abs(current.y - e.clientY)) < 5 && !current.up) return;
        if (across >= up || e.clientY > current.y) {
          finish(e, false);
          return;
        }
        if (up === current.up) return;
        current.up = up;
        onMove(up);
      }}
      onPointerUp={(e) => finish(e, true)}
      onPointerCancel={(e) => finish(e, false)}
      onLostPointerCapture={(e) => finish(e, false)}
    >
      <span />
    </div>
  );
}

/** Sample after showModal, and again on exit: a moving capsule is not an assumed centered rectangle. */
export function topDrawerOrigin(surface: HTMLElement, anchor: HTMLElement | null): Keyframe {
  if (!anchor?.isConnected) return { opacity: 0, transform: "none" };
  const a = anchor.getBoundingClientRect(),
    d = surface.getBoundingClientRect();
  if (!(a.width > 0 && a.height > 0 && d.width > 0 && d.height > 0)) return { opacity: 0, transform: "none" };
  const w = Math.min(a.width, d.width),
    h = Math.min(a.height, d.height);
  const inset = (d.width - w) / 2;
  const x = a.left + a.width / 2 - (d.left + d.width / 2),
    y = a.top + a.height / 2 - (d.top + h / 2);
  return {
    opacity: 1,
    clipPath: "inset(0px " + inset + "px " + (d.height - h) + "px " + inset + "px round " + h / 2 + "px)",
    transform: "translate(" + x + "px, " + y + "px)",
  };
}
