import { animateLockShackle, useMotionPolicy } from "@huhu/ui";
import { useLayoutEffect, useRef } from "react";
import type { SafeStatus, Session } from "./useSafeStatus.js";

export function useSafeLockMotion(active: boolean, confirmed?: SafeStatus) {
  const container = useRef<HTMLDivElement>(null);
  const previous = useRef<(Session & { locked: boolean }) | null>(null);
  const { reduced } = useMotionPolicy();
  const { instanceId, generation, locked } = confirmed ?? {};
  useLayoutEffect(() => {
    if (!active) {
      previous.current = null;
      return;
    }
    // Hold only session metadata across the pending state. The workspace has
    // already removed the old session's detail tree before this layout effect.
    if (!instanceId || generation === undefined || locked === undefined) return;
    const prior = previous.current;
    previous.current = { instanceId, generation, locked };
    if (
      reduced ||
      !prior ||
      prior.instanceId !== instanceId ||
      prior.generation >= generation ||
      prior.locked === locked
    )
      return;
    const hinge = container.current?.querySelector<SVGPathElement>(
      locked ? ".safe-lock-icon svg path" : "[data-safe-lock-action] svg path",
    );
    if (!hinge?.animate) return;
    const animation = animateLockShackle(hinge, locked);
    return () => animation.cancel();
  }, [active, instanceId, generation, locked, reduced]);
  return container;
}
