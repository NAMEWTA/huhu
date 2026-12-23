import { Plus, type LucideIcon } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useMotionPolicy } from "./motion.js";
import { Button, IconButton } from "./ui.js";

interface FloatingActionMenuProps {
  label: string;
  triggerRef: RefObject<HTMLButtonElement | null>;
  "data-testid"?: string;
  items: readonly { id: string; label: string; icon: LucideIcon; run(trigger: HTMLButtonElement): void }[];
}

const supportsPopover = typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function";

/** Keep the trigger and menu items stationary. Only the decorative layers travel. */
export function FloatingActionMenu({
  items,
  label,
  triggerRef: trigger,
  "data-testid": testId,
}: FloatingActionMenuProps) {
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const selection = useRef(0);

  useLayoutEffect(() => {
    if (!open) return;
    const panel = menu.current!;
    const button = trigger.current!;
    const visual = window.visualViewport;
    const position = () => {
      const anchor = button.getBoundingClientRect();
      const left = visual?.offsetLeft ?? 0;
      const top = visual?.offsetTop ?? 0;
      const width = visual?.width ?? document.documentElement.clientWidth;
      const height = visual?.height ?? document.documentElement.clientHeight;
      const below = Math.max(0, top + height - anchor.bottom - 14);
      const above = Math.max(0, anchor.top - top - 14);
      panel.style.setProperty("--drop-width", Math.max(0, width - 16) + "px");
      const flip = below < panel.scrollHeight + 2 && above > below;
      const space = flip ? above : below;
      panel.style.setProperty("--drop-height", space + "px");
      const size = panel.getBoundingClientRect();
      const y = Math.max(top + 8, flip ? anchor.top - 6 - size.height : anchor.bottom + 6);
      const x = Math.max(left + 8, Math.min(anchor.right, left + width - 8) - size.width);
      panel.style.setProperty("--drop-left", x + "px");
      panel.style.setProperty("--drop-top", y + "px");
      panel.toggleAttribute("data-scroll", panel.scrollHeight > space);
      panel.toggleAttribute(
        "data-anchor",
        Math.abs(x + size.width - anchor.right) < 1 && y === anchor.bottom + 6 && panel.scrollHeight <= space,
      );
    };
    panel.showPopover?.();
    panel.scrollTop = 0;
    position();
    panel.querySelectorAll("button")[selection.current]?.focus();
    const dismiss = (event: Event) => {
      if (root.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const blur = () => setOpen(false);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(position);
    observer?.observe(button);
    observer?.observe(panel);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    visual?.addEventListener("resize", position);
    visual?.addEventListener("scroll", position);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    window.addEventListener("blur", blur);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
      window.removeEventListener("blur", blur);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      visual?.removeEventListener("resize", position);
      visual?.removeEventListener("scroll", position);
      observer?.disconnect();
      panel.hidePopover?.();
    };
  }, [open, trigger]);

  useDropMotion(trigger, menu, open);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div
      ref={root}
      className="hu-drop-actions"
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        const key = event.key;
        if (open && key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
          return;
        }
        if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
        event.preventDefault();
        event.stopPropagation();
        const buttons = Array.from(menu.current!.querySelectorAll("button"));
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const last = key === "ArrowUp" || key === "End";
        if (!open || current === -1 || key === "Home" || key === "End")
          selection.current = last ? buttons.length - 1 : 0;
        else selection.current = (current + (last ? -1 : 1) + buttons.length) % buttons.length;
        if (!open) setOpen(true);
        else buttons[selection.current]?.focus();
      }}
    >
      <IconButton
        ref={trigger}
        icon={Plus}
        label={label}
        data-testid={testId}
        aria-controls={menuId}
        aria-expanded={open}
        onClick={() => {
          selection.current = 0;
          if (open) close();
          else setOpen(true);
        }}
      />
      <div
        id={menuId}
        role="group"
        popover={supportsPopover ? "manual" : undefined}
        ref={menu}
        aria-label={label}
        hidden={!open}
      >
        {items.map(({ id, label: itemLabel, icon: Icon, run }) => (
          <Button
            key={id}
            variant="ghost"
            data-quick-action={id}
            onPointerMove={(event) => {
              if (open && event.pointerType === "mouse" && !event.buttons)
                event.currentTarget.focus({ preventScroll: true });
            }}
            onClick={() => {
              const button = trigger.current;
              if (!open || !button) return;
              close();
              run(button);
            }}
          >
            <span aria-hidden className="hu-floating-action-shape" />
            <span className="hu-floating-action-label">
              <Icon size={16} aria-hidden />
              {itemLabel}
            </span>
          </Button>
        ))}
      </div>
    </div>
  );
}

// Measure the real button centers before animating either decorative layer.
function flights(trigger: HTMLElement, panel: HTMLElement) {
  const origin = trigger.getBoundingClientRect();
  const items = Array.from(panel.querySelectorAll("button"), (item) => ({ item, rect: item.getBoundingClientRect() }));
  const style = getComputedStyle(panel);
  const token = (name: string) => style.getPropertyValue(name).trim();
  const gap = parseFloat(token("--motion-drop-gap"));
  const flight = parseFloat(token("--motion-drop"));
  if (!Number.isFinite(flight + gap) || flight <= 0 || items.some(({ rect }) => !rect.width || !rect.height)) return [];

  return items.flatMap(({ item, rect }, index) => {
    const dx = origin.left + origin.width / 2 - rect.left - rect.width / 2;
    const dy = origin.top + origin.height / 2 - rect.top - rect.height / 2;
    const x = 15 / rect.width;
    const y = 15 / rect.height;
    const delay = index * gap;
    const drop = { borderRadius: "50%", backgroundColor: "var(--accent-strong)" };
    const start = { ...drop, transform: `translate(${dx}px,${dy}px) scale(${x},${y})`, opacity: 0 };
    const end = { borderRadius: "999px", transform: "none", backgroundColor: "var(--drop-color)", opacity: 1 };
    return [
      item.querySelector(".hu-floating-action-shape")!.animate(
        [
          start,
          {
            ...drop,
            transform: `translate(${dx}px,${dy * 0.73}px) scale(${x},${y * 1.8})`,
            opacity: 1,
            offset: 0.18,
            easing: token("--ease-drop-rise"),
          },
          {
            ...drop,
            transform: `translate(${dx * 0.9}px,3px) scale(${x * 1.28},${y * 1.12})`,
            offset: 0.48,
            easing: token("--ease-drop-expand"),
          },
          { ...end, transform: "translate(0,-1px) scale(1.025,1)", offset: 0.84 },
          end,
        ],
        { duration: flight, delay, fill: "backwards" },
      ),
      item.querySelector(".hu-floating-action-label")!.animate(
        [
          { transform: "translateY(-3px)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { duration: flight * 0.35, delay: delay + flight * 0.65, fill: "backwards", easing: token("--ease-out") },
      ),
    ];
  });
}

function useDropMotion(
  trigger: RefObject<HTMLButtonElement | null>,
  menu: RefObject<HTMLDivElement | null>,
  open: boolean,
) {
  const { reduced } = useMotionPolicy();
  useLayoutEffect(() => {
    const panel = menu.current!;
    if (!open || reduced || typeof panel.animate !== "function" || panel.hasAttribute("data-scroll")) return;
    const preference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (preference?.matches) return;
    const effects = flights(trigger.current!, panel);
    const settle = () => {
      for (const effect of effects) effect.cancel();
    };
    preference?.addEventListener("change", settle);
    window.addEventListener("resize", settle);
    window.visualViewport?.addEventListener("resize", settle);
    panel.addEventListener("scroll", settle);
    return () => {
      preference?.removeEventListener("change", settle);
      window.removeEventListener("resize", settle);
      window.visualViewport?.removeEventListener("resize", settle);
      panel.removeEventListener("scroll", settle);
      settle();
    };
  }, [open, reduced, trigger, menu]);
}
