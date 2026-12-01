import { type LucideIcon, MoreVertical } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import "./menus.css";

export type MenuItem = {
  label: string;
  run(): void;
  disabled?: boolean;
  /** 有值即为 menuitemcheckbox，由 aria-checked 呈现状态；"mixed" 表示组合偏好只开了一部分。 */
  checked?: boolean | "mixed";
  danger?: boolean;
  /** 禁用或状态说明，悬停时显示。 */
  title?: string;
  testId?: string;
};
export type MenuEntry = MenuItem | "separator" | { heading: string };

const gap = 4;
const margin = 8;

/** 显式探测原生 Popover API；缺失时由 React 受控状态和脚本定位接管开合（确认原型 kit/proto-ui.js 同一探测）。 */
const nativePopover = () => typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;

/** 浏览器没有锚点定位（或没有原生 Popover）时，按触发器与视口矩形放置、翻转并限界；有锚点定位时由样式层负责。 */
function placeByScript(menu: HTMLElement, trigger: HTMLElement, align: "start" | "end", force: boolean) {
  if (!force && typeof CSS !== "undefined" && CSS.supports("position-area", "block-end")) return;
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

const markOf = (checked: MenuItem["checked"]) => (checked === true ? "✓" : checked === "mixed" ? "–" : "");

/**
 * 图标触发器 + 菜单。有原生 Popover API 时用 popover="auto"（command invoker 开关、锚点定位并翻转，缺锚点定位时脚本回退）；
 * 没有时用 React 受控 open 状态：data-open 与默认隐藏样式、脚本定位、外点与 Esc 关闭并回焦触发器。
 * 方向键、Home/End 在条目间移动，Enter/Space 激活；
 * 参考 modern-web-guidance 的 menu 与 viewport-aware-dropdowns 指南，回退结构取自确认原型 kit/proto-ui.js 的 popup()。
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
  const native = nativePopover();
  const keyboardOpen = useRef(false);
  const wasOpen = useRef(false);
  const afterClose = useRef<(() => void) | null>(null);
  const items = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)') ?? [])];

  /** 两条路径共用的开合收尾：打开时定位并按需聚焦首项；关闭时回焦触发器并执行排队的动作。 */
  function settle(opened: boolean) {
    const node = menu.current;
    if (!node) return;
    if (opened) {
      if (trigger.current) placeByScript(node, trigger.current, align, !native);
      if (keyboardOpen.current) items()[0]?.focus({ preventScroll: true });
      return;
    }
    keyboardOpen.current = false;
    const active = node.ownerDocument.activeElement;
    if (trigger.current?.isConnected && (!active || active === node.ownerDocument.body || node.contains(active))) trigger.current.focus({ preventScroll: true });
    const run = afterClose.current;
    afterClose.current = null;
    if (run) queueMicrotask(run);
  }

  function close() {
    if (native) menu.current?.hidePopover();
    else setOpen(false);
  }

  useEffect(() => {
    const node = menu.current;
    if (!node || !native) return;
    function toggled(event: Event) {
      const opened = (event as ToggleEvent).newState === "open";
      setOpen(opened);
      settle(opened);
    }
    node.addEventListener("toggle", toggled);
    return () => node.removeEventListener("toggle", toggled);
  }, [align, native]);

  // 无原生 Popover：开合由 open 状态驱动，状态提交后再定位、聚焦与回焦。
  useLayoutEffect(() => {
    if (native) return;
    if (open !== wasOpen.current) {
      wasOpen.current = open;
      settle(open);
    }
  }, [open, native]);

  useLayoutEffect(() => {
    if (!open) return;
    const node = menu.current;
    const anchor = trigger.current;
    if (!node || !anchor) return;
    const update = () => placeByScript(node, anchor, align, !native);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, align, native]);

  // 无原生 Popover：自己负责外点与 Esc 关闭（原生 popover="auto" 由浏览器处理）。
  useEffect(() => {
    if (native || !open) return;
    const doc = trigger.current?.ownerDocument ?? document;
    const outside = (event: Event) => {
      const target = event.target as Node | null;
      if (target && (menu.current?.contains(target) || trigger.current?.contains(target))) return;
      setOpen(false);
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    };
    doc.addEventListener("pointerdown", outside, true);
    doc.addEventListener("keydown", escape, true);
    return () => {
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("keydown", escape, true);
    };
  }, [open, native]);

  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Tab") {
      close();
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

  /** 无原生 Popover 时，焦点离开触发器与菜单（如鼠标打开后按 Tab / Shift+Tab）就收起菜单，避免菜单悬在已离开的焦点之外。 */
  function leave(event: FocusEvent<HTMLElement>) {
    if (native || !open) return;
    const next = event.relatedTarget;
    if (!(next instanceof Node) || (!menu.current?.contains(next) && !trigger.current?.contains(next))) setOpen(false);
  }

  const target = !native ? {} : invokerCommands() ? { commandfor: id, command: "toggle-popover" } : { popoverTarget: id };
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
        onBlur={leave}
        onClick={(event) => {
          keyboardOpen.current = event.detail === 0;
          if (!native) setOpen((current) => !current);
        }}
        onKeyDown={(event) => {
          if (!native && open && event.key === "Tab") setOpen(false);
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
      <div
        ref={menu}
        id={id}
        popover={native ? "auto" : undefined}
        role="menu"
        aria-label={label}
        className="ssh-floating-menu"
        data-align={align}
        data-fallback={native ? undefined : "true"}
        data-open={!native && open ? "true" : undefined}
        onBlur={leave}
        onKeyDown={key}
      >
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
              title={entry.title}
              data-danger={entry.danger || undefined}
              data-testid={entry.testId}
              data-entry={index}
              onPointerMove={(event) => {
                if (event.pointerType === "mouse" && event.currentTarget !== document.activeElement) event.currentTarget.focus({ preventScroll: true });
              }}
              onClick={() => {
                afterClose.current = entry.run;
                close();
              }}
            >
              <span className="ssh-menu-mark" aria-hidden="true">
                {markOf(entry.checked)}
              </span>
              <span>{entry.label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
