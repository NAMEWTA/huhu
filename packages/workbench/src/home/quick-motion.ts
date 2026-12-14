import { useMotionPolicy } from "@huhu/ui";
import { useLayoutEffect, useRef, type RefObject } from "react";

// Every layer shares the whole timeline, including the holds before and after its own flight.
function flights(trigger: HTMLElement, panel: HTMLElement) {
  const origin = trigger.getBoundingClientRect();
  const items = Array.from(panel.querySelectorAll("button"), (item) => ({ item, rect: item.getBoundingClientRect() }));
  const style = getComputedStyle(panel);
  const token = (name: string) => style.getPropertyValue(name).trim();
  const gap = parseFloat(token("--motion-drop-gap"));
  const flight = parseFloat(token("--motion-drop"));
  const duration = flight + gap * (items.length - 1);
  if (!Number.isFinite(duration) || duration <= 0 || items.some(({ rect }) => !rect.width || !rect.height)) return [];

  return items.flatMap(({ item, rect }, index) => {
    const dx = origin.left + origin.width / 2 - rect.left - rect.width / 2;
    const dy = origin.top + origin.height / 2 - rect.top - rect.height / 2;
    const x = 15 / rect.width;
    const y = 15 / rect.height;
    const offset = (progress: number) => (index * gap + flight * progress) / duration;
    const drop = { borderRadius: "50%", backgroundColor: "var(--accent-strong)" };
    const start = { ...drop, transform: `translate(${dx}px,${dy}px) scale(${x},${y})`, opacity: 0 };
    const end = { borderRadius: "999px", transform: "none", backgroundColor: "var(--drop-color)", opacity: 1 };
    const label = { transform: "none", opacity: 1 };
    return [
      item.querySelector(".shell-home-quick-shape")!.animate(
        [
          { ...start, offset: 0 },
          { ...start, offset: offset(0) },
          { ...drop, transform: `translate(${dx}px,${dy * 0.73}px) scale(${x},${y * 1.8})`, opacity: 1, offset: offset(0.18), easing: token("--ease-drop-rise") },
          { ...drop, transform: `translate(${dx * 0.9}px,-3px) scale(${x * 1.28},${y * 1.12})`, offset: offset(0.48), easing: token("--ease-drop-expand") },
          { ...end, transform: "translate(0,1px) scale(1.025,1)", offset: offset(0.84) },
          { ...end, offset: offset(1) },
          { ...end, offset: 1 },
        ],
        duration,
      ),
      item.querySelector(".shell-home-quick-label")!.animate(
        [
          { opacity: 0, offset: 0 },
          { transform: "translateY(3px)", opacity: 0, offset: offset(0.65), easing: token("--ease-out") },
          { ...label, offset: offset(1) },
          { ...label, offset: 1 },
        ],
        duration,
      ),
    ];
  });
}

export function useQuickMotion(trigger: RefObject<HTMLButtonElement | null>, menu: RefObject<HTMLDivElement | null>, open: boolean) {
  const { reduced } = useMotionPolicy();
  const running = useRef<Animation[]>([]);
  const previous = useRef(false);

  useLayoutEffect(() => {
    const panel = menu.current!;
    function settle() {
      for (const effect of running.current) effect.cancel();
      running.current = [];
      panel.removeAttribute("data-returning");
    }
    window.addEventListener("resize", settle);
    panel.addEventListener("scroll", settle);
    return () => {
      window.removeEventListener("resize", settle);
      panel.removeEventListener("scroll", settle);
      settle();
    };
  }, [menu, reduced]);

  useLayoutEffect(() => {
    const panel = menu.current!;
    if (previous.current === open) return;
    previous.current = open;
    if (reduced || typeof panel.animate !== "function") return;
    panel.toggleAttribute("data-returning", !open);
    const group = running.current;
    if (!group.length) {
      running.current = flights(trigger.current!, panel);
      // A settled menu can have moved or scrolled since it was opened.
      if (!open) for (const effect of running.current) effect.finish();
    }
    const effects = running.current;
    // play() at the destination would rewind to the opposite edge on a same-frame toggle.
    if (effects.every((effect) => (open ? Number(effect.currentTime) >= Number(effect.effect?.getComputedTiming().endTime) : !effect.currentTime))) {
      for (const effect of effects) effect.cancel();
      running.current = [];
      panel.removeAttribute("data-returning");
      return;
    }
    const rate = open ? 1 : -parseFloat(getComputedStyle(panel).getPropertyValue("--motion-return-rate"));
    for (const effect of effects) {
      effect.playbackRate = rate;
      effect.play();
    }
    let current = true;
    void Promise.allSettled(effects.map((effect) => effect.finished)).then(() => {
      if (!current || running.current !== effects) return;
      running.current = [];
      panel.removeAttribute("data-returning");
    });
    return () => {
      current = false;
    };
  }, [open, reduced, trigger, menu]);
}
