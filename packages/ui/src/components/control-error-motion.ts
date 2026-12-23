import { useEffect, useRef, type RefObject } from "react";
import { MOTION_TOKENS, springEasing, useMotionPolicy } from "./motion.js";

/** A new error gives a single spatial cue. Text, validity and focus remain owned by the caller. */
export function useControlErrorMotion(target: RefObject<HTMLElement | null>, error: string | null) {
  const { reduced } = useMotionPolicy();
  const previous = useRef<string | null>(null);
  useEffect(() => {
    const changed = previous.current !== error;
    previous.current = error;
    if (!changed || !error || reduced) return;
    const animation = target.current?.animate?.(
      [{ translate: "0" }, { translate: "-4px" }, { translate: "3px" }, { translate: "0" }],
      {
        duration: MOTION_TOKENS.enter,
        easing: springEasing("snappy"),
      },
    );
    return () => animation?.cancel();
  }, [error, reduced, target]);
}
