import { useLayoutEffect, type RefObject } from "react";
import { useCrossfadePaneActive } from "./CrossfadeSwitch.js";
import { useMotionPolicy } from "./motion.js";

const radius = 96;

/** Mark positioned cards with data-edge-light so they share one pointer and one frame. */
export function useEdgeLight(container: RefObject<HTMLElement | null>, enabled: boolean) {
  const active = useCrossfadePaneActive();
  const { reduced } = useMotionPolicy();
  useLayoutEffect(() => {
    const grid = container.current;
    if (
      !active ||
      !enabled ||
      reduced ||
      !grid ||
      !window.CSS?.supports?.("mask-composite", "exclude") ||
      typeof window.matchMedia !== "function"
    )
      return;
    const media = window.matchMedia("(hover: hover) and (forced-colors: none)");
    let lit = new Set<HTMLElement>();
    let frame = 0;
    let x = 0;
    let y = 0;
    function clear() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      for (const tile of lit) tile.removeAttribute("data-lit");
      lit.clear();
    }
    function move(event: PointerEvent) {
      if (!media.matches || event.pointerType === "touch" || event.buttons) return clear();
      x = event.clientX;
      y = event.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        // Read all bounds before writing. The same viewport point lights both sides of a gap.
        const bounds = Array.from(grid!.querySelectorAll<HTMLElement>("[data-edge-light]"), (tile) => ({
          tile,
          rect: tile.getBoundingClientRect(),
        }));
        const next = new Set<HTMLElement>();
        for (const { tile, rect } of bounds) {
          if (
            !rect.width ||
            !rect.height ||
            x < rect.left - radius ||
            x > rect.right + radius ||
            y < rect.top - radius ||
            y > rect.bottom + radius
          )
            continue;
          if (
            Math.min(
              Math.abs(x - rect.left),
              Math.abs(x - rect.right),
              Math.abs(y - rect.top),
              Math.abs(y - rect.bottom),
            ) > radius
          )
            continue;
          tile.style.setProperty("--light-x", `${x - rect.left}px`);
          tile.style.setProperty("--light-y", `${y - rect.top}px`);
          tile.toggleAttribute("data-lit", true);
          next.add(tile);
        }
        for (const tile of lit) if (!next.has(tile)) tile.removeAttribute("data-lit");
        lit = next;
      });
    }
    const controller = new AbortController();
    const options = { signal: controller.signal };
    grid.addEventListener("pointermove", move, options);
    for (const type of ["pointerleave", "pointercancel", "pointerdown", "dragstart"])
      grid.addEventListener(type, clear, options);
    document.addEventListener("scroll", clear, { ...options, capture: true });
    document.addEventListener("keydown", clear, options);
    window.addEventListener("resize", clear, options);
    window.addEventListener("blur", clear, options);
    media.addEventListener("change", clear, options);
    return () => {
      controller.abort();
      clear();
    };
  }, [active, enabled, reduced, container]);
}
