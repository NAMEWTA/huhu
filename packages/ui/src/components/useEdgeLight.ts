import { useLayoutEffect, type RefObject } from "react";
import { useCrossfadePaneActive } from "./CrossfadeSwitch.js";
import { useMotionPolicy } from "./motion.js";

/** One pointer and one pending frame for the grid. Only the hit card's light moves. */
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
    const media = window.matchMedia("(hover: hover) and (pointer: fine) and (forced-colors: none)");
    let lit: { card: HTMLElement; light: HTMLElement } | undefined;
    let frame: number | undefined;
    let pending: PointerEvent | undefined;
    function clear() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      pending = undefined;
      lit?.card.removeAttribute("data-lit");
      lit?.light.style.removeProperty("transform");
      lit = undefined;
    }
    const paint = () => {
      frame = undefined;
      if (!pending) return;
      const { target, clientX, clientY } = pending;
      pending = undefined;
      const card = target instanceof Element && target.closest<HTMLElement>("[data-edge-light]");
      if (!card || !grid.contains(card)) return clear();
      const rect = card.getBoundingClientRect();
      if (clientX < rect.left || clientX >= rect.right || clientY < rect.top || clientY >= rect.bottom) return clear();
      const x = clientX - rect.left - card.clientLeft;
      const y = clientY - rect.top - card.clientTop;
      if (lit?.card !== card) {
        clear();
        const light = card.querySelector<HTMLElement>(":scope > .hu-edge-light > span");
        if (!light) return;
        lit = { card, light };
        card.toggleAttribute("data-lit", true);
      }
      lit.light.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };
    function move(event: PointerEvent) {
      if (!media.matches || event.pointerType === "touch" || event.buttons) return clear();
      pending = event;
      frame ??= requestAnimationFrame(paint);
    }
    const controller = new AbortController();
    const options = { signal: controller.signal };
    grid.addEventListener("pointermove", move, options);
    for (const type of ["pointerleave", "pointercancel", "pointerdown", "dragstart"])
      grid.addEventListener(type, clear, options);
    document.addEventListener("scroll", clear, { ...options, capture: true });
    document.addEventListener("keydown", clear, options);
    window.visualViewport?.addEventListener("scroll", clear, options);
    window.visualViewport?.addEventListener("resize", clear, options);
    window.addEventListener("resize", clear, options);
    window.addEventListener("blur", clear, options);
    media.addEventListener("change", clear, options);
    return () => {
      controller.abort();
      clear();
    };
  }, [active, enabled, reduced, container]);
}
