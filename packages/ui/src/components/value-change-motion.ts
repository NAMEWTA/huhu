import { useLayoutEffect, useRef, type RefObject } from "react";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

/** Animate the committed value once, without holding or interpolating the previous contents. */
export function useValueChangeMotion(target: RefObject<HTMLElement | null>, value: string | number) {
  const previous = useRef(value);
  const { reduced } = useMotionPolicy();
  useLayoutEffect(() => {
    const changed = previous.current !== value;
    previous.current = value;
    if (!changed || reduced || !target.current?.animate) return;
    const animation = target.current.animate(
      [
        { transform: "translateY(6px)", opacity: 0.35 },
        { transform: "translateY(0)", opacity: 1 },
      ],
      { duration: MOTION_TOKENS.enter, easing: "ease-out" },
    );
    return () => animation.cancel();
  }, [target, value, reduced]);
}
