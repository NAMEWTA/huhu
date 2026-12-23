import { useLayoutEffect, useRef, type Ref } from "react";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

function firstCharacter(text: string) {
  const point = text.codePointAt(0);
  return point === undefined ? "" : String.fromCodePoint(point);
}

export function InitialAvatar({ name, detail, ref }: { name: string; detail?: boolean; ref?: Ref<HTMLSpanElement> }) {
  return (
    <span className="hu-control-initial" aria-hidden="true" data-detail={detail || undefined} ref={ref}>
      {firstCharacter(name)}
    </span>
  );
}

/** Capture only the row geometry. Never clone the row, detail or surrounding document. */
export function useInitialTransition({
  active,
  value,
  revision,
}: {
  active: boolean;
  value: string | undefined;
  revision: number;
}) {
  const { reduced } = useMotionPolicy();
  const origin = useRef<DOMRect | null>(null);
  const destination = useRef<HTMLSpanElement>(null);

  function capture(row: HTMLElement) {
    origin.current = reduced ? null : (row.querySelector(".hu-control-initial")?.getBoundingClientRect() ?? null);
  }

  useLayoutEffect(() => {
    const from = origin.current;
    origin.current = null;
    const target = destination.current;
    if (!from?.width || !target || !active || reduced || document.hidden || typeof target.animate !== "function")
      return;
    const to = target.getBoundingClientRect();
    if (!to.width) return;
    // Aim at the resting position of an entering MasterDetailPane.
    const pane = target.closest(".hu-master-detail-detail");
    const container = pane?.parentElement;
    const offset =
      pane && container?.dataset["layout"] === "stack"
        ? pane.getBoundingClientRect().left - container.getBoundingClientRect().left
        : 0;
    const left = to.left - offset;
    const badge = document.createElement("span");
    badge.className = "hu-control-initial";
    badge.setAttribute("data-detail", "");
    badge.setAttribute("data-moving", "");
    badge.setAttribute("aria-hidden", "true");
    badge.inert = true;
    badge.textContent = firstCharacter(target.textContent ?? "");
    badge.style.left = left + "px";
    badge.style.top = to.top + "px";
    document.body.append(badge);
    let move: Animation;
    try {
      move = badge.animate(
        [
          { transform: `translate(${from.left - left}px, ${from.top - to.top}px) scale(${from.width / to.width})` },
          { transform: "translate(0, 0) scale(1)" },
        ],
        {
          duration: 380,
          easing: MOTION_TOKENS.easeOut,
        },
      );
    } catch {
      badge.remove();
      return;
    }
    function clear() {
      badge.remove();
      window.removeEventListener("resize", stop);
      document.removeEventListener("scroll", stop, true);
    }
    function stop() {
      if (!badge.isConnected) return;
      move.cancel();
      clear();
    }
    window.addEventListener("resize", stop);
    document.addEventListener("scroll", stop, true);
    void move.finished.then(clear, clear);
    return stop;
  }, [active, value, revision, reduced]);

  return { destination, capture };
}
