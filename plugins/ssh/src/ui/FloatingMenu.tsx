import { type LucideIcon, MoreVertical } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import "./menus.css";

export type MenuItem = {
  label: string;
  run(): void;
  disabled?: boolean;
  /** 有值即为 menuitemcheckbox，由 aria-checked 呈现状态。 */
  checked?: boolean;
  danger?: boolean;
  testId?: string;
};
export type MenuEntry = MenuItem | "separator" | { heading: string };

const gap = 4;
const margin = 8;

/** 浏览器没有锚点定位时，按触发器与视口矩形放置、翻转并限界；有锚点定位时由样式层负责。 */
function placeByScript(menu: HTMLElement, trigger: HTMLElement, align: "start" | "end") {
  if (typeof CSS !== "undefined" && CSS.supports("position-area", "block-end")) return;
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  menu.style.position = "fixed";
  menu.style.inset = "auto";
  menu.style.margin = "0";
  menu.style.maxBlockSize = `${Math.max(120, viewportHeight - margin * 2)}px`;
  const anchor = trigger.getBoundingClientRect();
  const { width, height } = menu.getBoundingClientRect();
  const below = anchor.bottom + gap;
  const above = anchor.top - gap - height;
  const top = below + height <= viewportHeight - margin || above < margin ? below : above;
  const left = align === "end" ? anchor.right - width : anchor.left;
  menu.style.top = `${Math.max(margin, Math.min(top, viewportHeight - height - margin))}px`;
  menu.style.left = `${Math.max(margin, Math.min(left, viewportWidth - width - margin))}px`;
}

/** 没有 invoker commands 的运行环境退回 popovertarget，由同一个 popover 负责开合。 */
const invokerCommands = () => typeof HTMLButtonElement !== "undefined" && "command" in HTMLButtonElement.prototype;

/**
 * 图标触发器 + 原生 popover="auto" 菜单（command invoker 开关、锚点定位并翻转，缺锚点定位时脚本回退）。
 * 方向键、Home/End 在条目间移动，Enter/Space 激活，Esc 与外点关闭并把焦点还给触发器；
 * 参考 modern-web-guidance 的 menu 与 viewport-aware-dropdowns 指南。
 */
export function FloatingMenu({
  label,
  entries,
  icon: Icon = MoreVertical,
  align = "end",
  disabled = false,
  className = "",
  testId,
  children,
}: {
  label: string;
  entries: readonly MenuEntry[];
  icon?: LucideIcon;
  align?: "start" | "end";
  disabled?: boolean;
  className?: string;
  testId?: string;
  children?: ReactNode;
}) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const keyboardOpen = useRef(false);
  const afterClose = useRef<(() => void) | null>(null);
  const items = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)') ?? [])];

  useEffect(() => {
    const node = menu.current;
    if (!node) return;
    function toggled(event: Event) {
      const opened = (event as ToggleEvent).newState === "open";
      setOpen(opened);
      if (opened) {
        if (trigger.current) placeByScript(node!, trigger.current, align);
        if (keyboardOpen.current) items()[0]?.focus({ preventScroll: true });
        return;
      }
      keyboardOpen.current = false;
      const active = node!.ownerDocument.activeElement;
      if (trigger.current?.isConnected && (!active || active === node!.ownerDocument.body || node!.contains(active))) trigger.current.focus({ preventScroll: true });
      const run = afterClose.current;
      afterClose.current = null;
      if (run) queueMicrotask(run);
    }
    node.addEventListener("toggle", toggled);
    return () => node.removeEventListener("toggle", toggled);
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    const node = menu.current;
    const anchor = trigger.current;
    if (!node || !anchor) return;
    const update = () => placeByScript(node, anchor, align);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, align]);

  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Tab") {
      menu.current?.hidePopover();
      return;
    }
    const current = items();
    const at = current.indexOf(event.target as HTMLButtonElement);
    if (event.key === " " && at >= 0 && current[at]?.getAttribute("role") === "menuitemcheckbox") {
      // Space 切换勾选项但保持菜单打开（Enter 与点击会在切换后收起）。
      event.preventDefault();
      const entry = entries[Number(current[at].dataset["entry"])];
      if (entry && typeof entry === "object" && "run" in entry) entry.run();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) || !current.length) return;
    event.preventDefault();
    event.stopPropagation();
    const next = event.key === "Home" ? 0 : event.key === "End" ? current.length - 1 : (at + (event.key === "ArrowUp" ? -1 : 1) + current.length) % current.length;
    current[next]?.focus({ preventScroll: true });
  }

  const target = invokerCommands() ? { commandfor: id, command: "toggle-popover" } : { popoverTarget: id };
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`hu-icon-btn ssh-tool-button ${className}`.trim()}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        data-testid={testId}
        {...(target as Record<string, string>)}
        onClick={(event) => {
          keyboardOpen.current = event.detail === 0;
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" || disabled) return;
          event.preventDefault();
          if (open) items()[0]?.focus({ preventScroll: true });
          else {
            keyboardOpen.current = true;
            trigger.current?.click();
          }
        }}
      >
        {children ?? <Icon size={16} aria-hidden />}
      </button>
      <div ref={menu} id={id} popover="auto" role="menu" aria-label={label} className="ssh-floating-menu" data-align={align} onKeyDown={key}>
        {entries.map((entry, index) => {
          if (entry === "separator") return <hr key={index} />;
          if ("heading" in entry)
            return (
              <p key={index} className="ssh-floating-heading">
                {entry.heading}
              </p>
            );
          const checkable = entry.checked !== undefined;
          return (
            <button
              key={`${index}:${entry.label}`}
              type="button"
              role={checkable ? "menuitemcheckbox" : "menuitem"}
              aria-checked={checkable ? entry.checked : undefined}
              disabled={entry.disabled}
              tabIndex={-1}
              data-danger={entry.danger || undefined}
              data-testid={entry.testId}
              data-entry={index}
              onPointerMove={(event) => {
                if (event.pointerType === "mouse" && event.currentTarget !== document.activeElement) event.currentTarget.focus({ preventScroll: true });
              }}
              onClick={() => {
                afterClose.current = entry.run;
                menu.current?.hidePopover();
              }}
            >
              <span>{entry.label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
