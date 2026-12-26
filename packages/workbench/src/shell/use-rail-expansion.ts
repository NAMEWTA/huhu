import { useLayoutEffect, useRef, useState } from "react";

export function useRailExpansion(visible: boolean, id: string) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<"icons" | "floating" | "pinned">("icons");
  const floating = useRef<symbol | null>(null);
  const collapse = () => {
    setState("icons");
    trigger.current?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    if (!visible) {
      setState("icons");
      return;
    }
    if (state !== "floating") return;
    floating.current = Symbol();
    const dismiss = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector('dialog[open], [role="menu"], [role="listbox"]')
      )
        return;
      collapse();
    };
    const outside = (event: PointerEvent) => {
      if (
        !(event.target instanceof Element) ||
        trigger.current?.contains(event.target) ||
        document.getElementById(id)?.contains(event.target) ||
        event.target.closest('dialog, [role="menu"], [role="listbox"]')
      )
        return;
      collapse();
      // Clicking a blank surface resets focus to body after pointerdown.
      // Keep an intentional focus change to a field, button or dialog.
      queueMicrotask(() => {
        if (document.activeElement === document.body && trigger.current?.isConnected)
          trigger.current.focus({ preventScroll: true });
      });
    };
    window.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", outside, true);
    return () => {
      floating.current = null;
      window.removeEventListener("keydown", dismiss);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [state, visible, id]);
  return {
    trigger,
    expanded: state !== "icons",
    pinned: state === "pinned",
    collapse,
    collapseIfDenied: (result: boolean | Promise<boolean>) => {
      const owner = floating.current;
      void Promise.resolve(result).then((allowed) => {
        if (!allowed && owner && owner === floating.current) collapse();
      });
    },
    toggle: () => setState((current) => (current === "icons" ? "floating" : "icons")),
    pin: () => setState((current) => (current === "pinned" ? "floating" : "pinned")),
  };
}
