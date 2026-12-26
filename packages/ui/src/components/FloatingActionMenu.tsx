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

// Some hosts collapse a selection onto the newly focused control. Repair only
// that collapse, never a selection changed by the editor's own blur handler.
function focusControl(button: HTMLButtonElement | null | undefined, preventScroll = false) {
  if (!button) return;
  const selection = button.ownerDocument.getSelection();
  const range =
    selection &&
    !selection.isCollapsed &&
    selection.rangeCount === 1 &&
    !button.closest(".hu-drop-actions")?.contains(selection.anchorNode)
      ? selection.getRangeAt(0).cloneRange()
      : null;
  const reverse = range && selection?.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset;
  button.focus({ preventScroll });
  if (
    !range ||
    range.collapsed ||
    !range.commonAncestorContainer.isConnected ||
    !selection?.isCollapsed ||
    !button.contains(selection.anchorNode)
  )
    return;
  if (reverse) selection.setBaseAndExtent(range.endContainer, range.endOffset, range.startContainer, range.startOffset);
  else selection.setBaseAndExtent(range.startContainer, range.startOffset, range.endContainer, range.endOffset);
}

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
  const [retained, setRetained] = useState(false);
  const visible = open || retained;
  const selection = useRef(0);

  useLayoutEffect(() => {
    if (!visible) return;
    const panel = menu.current!;
    panel.showPopover?.();
    return () => panel.hidePopover?.();
  }, [visible]);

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
    panel.scrollTop = 0;
    position();
    focusControl(panel.querySelectorAll("button")[selection.current]);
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
    };
  }, [open, trigger]);

  useDropMotion(trigger, menu, open, setRetained);

  function close() {
    setOpen(false);
    focusControl(trigger.current, true);
  }

  return (
    <div
      ref={root}
      className="hu-drop-actions"
      onMouseDown={(event) => {
        // Do not let a pointer press collapse a text editor's selection.
        const range = event.currentTarget.ownerDocument.getSelection();
        if (event.button === 0 && range && !range.isCollapsed && !event.currentTarget.contains(range.anchorNode))
          event.preventDefault();
      }}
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
        else focusControl(buttons[selection.current]);
      }}
    >
      <IconButton
        ref={trigger}
        icon={Plus}
        label={label}
        data-testid={testId}
        aria-controls={menuId}
        aria-expanded={open}
        data-drop-active={visible || undefined}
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
        hidden={!visible}
        inert={!open}
      >
        {items.map(({ id, label: itemLabel, icon: Icon, run }) => (
          <Button
            key={id}
            variant="ghost"
            data-quick-action={id}
            onPointerMove={(event) => {
              if (open && event.pointerType === "mouse" && !event.buttons) focusControl(event.currentTarget, true);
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
function flights(trigger: HTMLElement, panel: HTMLElement, entering: boolean) {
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
    const delay = (entering ? index : items.length - index - 1) * gap;
    const start = { transform: `translate(${dx}px,${dy}px) scale(${x},${y})`, opacity: 0 };
    const end = { transform: "none", opacity: 1 };
    const labelStart = { transform: "translateY(-3px)", opacity: 0 };
    const keyframes = (from: Keyframe) => (entering ? [from, end] : [end, from]);
    const easing = token(entering ? "--ease-drop-expand" : "--ease-drop-rise") || "ease";
    return [
      item
        .querySelector(".hu-floating-action-shape")!
        .animate(keyframes(start), { duration: flight, delay, fill: entering ? "backwards" : "both", easing }),
      item.querySelector(".hu-floating-action-label")!.animate(keyframes(labelStart), {
        duration: flight * 0.35,
        delay: delay + (entering ? flight * 0.65 : 0),
        fill: entering ? "backwards" : "both",
        easing,
      }),
    ];
  });
}

function useDropMotion(
  trigger: RefObject<HTMLButtonElement | null>,
  menu: RefObject<HTMLDivElement | null>,
  open: boolean,
  setRetained: (visible: boolean) => void,
) {
  const { reduced } = useMotionPolicy();
  const lastOpen = useRef(false);
  useLayoutEffect(() => {
    const panel = menu.current!;
    const changed = lastOpen.current !== open;
    lastOpen.current = open;
    const preference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (
      !changed ||
      reduced ||
      preference?.matches ||
      typeof panel.animate !== "function" ||
      panel.hasAttribute("data-scroll")
    ) {
      setRetained(false);
      return;
    }
    const effects = flights(trigger.current!, panel, open);
    setRetained(effects.length > 0);
    let live = true;
    if (!open && effects.length)
      void Promise.allSettled(effects.map((effect) => effect.finished)).then(() => {
        if (live) {
          for (const effect of effects) effect.cancel();
          setRetained(false);
        }
      });
    const settle = () => {
      for (const effect of effects) effect.cancel();
    };
    preference?.addEventListener("change", settle);
    window.addEventListener("resize", settle);
    window.visualViewport?.addEventListener("resize", settle);
    panel.addEventListener("scroll", settle);
    return () => {
      live = false;
      preference?.removeEventListener("change", settle);
      window.removeEventListener("resize", settle);
      window.visualViewport?.removeEventListener("resize", settle);
      panel.removeEventListener("scroll", settle);
      settle();
    };
  }, [open, reduced, trigger, menu, setRetained]);
}
