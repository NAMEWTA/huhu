import "./menus.css";
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

const controls = "button, input, select, [role='button']";

/** 单行 role="toolbar"：只有一个 Tab 入口，左右方向键与 Home/End 在控件间移动（粗略的 roving tabindex）。 */
export function Toolbar({
  label,
  className = "",
  controlsId,
  children,
}: {
  label: string;
  className?: string;
  controlsId?: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLElement | null>(null);
  const items = () =>
    [...(root.current?.querySelectorAll<HTMLElement>(controls) ?? [])].filter(
      (item) => !item.closest("[popover]") && !(item as HTMLButtonElement).disabled,
    );
  const apply = () => {
    const all = items();
    const stop = current.current && all.includes(current.current) ? current.current : all[0];
    for (const item of all) item.tabIndex = item === stop ? 0 : -1;
  };
  useLayoutEffect(apply);
  function key(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (
      target.closest("[popover]") ||
      (target instanceof HTMLInputElement && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
    )
      return;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const all = items();
    const at = all.indexOf(target);
    if (at < 0) return;
    event.preventDefault();
    const rtl = getComputedStyle(root.current!).direction === "rtl";
    const step = event.key === "ArrowRight" ? (rtl ? -1 : 1) : -1;
    const next =
      event.key === "Home" ? 0 : event.key === "End" ? all.length - 1 : (at + step + all.length) % all.length;
    all[next]?.focus();
  }
  return (
    <div
      ref={root}
      role="toolbar"
      aria-label={label}
      aria-controls={controlsId}
      className={`ssh-toolbar ${className}`.trim()}
      onKeyDown={key}
      onFocus={(event) => {
        if (!items().includes(event.target as HTMLElement)) return;
        current.current = event.target as HTMLElement;
        apply();
      }}
    >
      {children}
    </div>
  );
}
