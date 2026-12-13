import { Button, useCrossfadePaneActive, useNarrowNavigation } from "@huhu/ui";
import { BookOpen, FilePlus, ListPlus, Plus, SquarePen } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { useQuickActions } from "../shell/QuickCapture.js";

const icons = { "inbox.capture": SquarePen, "tasks.new": ListPlus, "notes.new": FilePlus, "ledger.record": BookOpen };

export function HomeQuickActions({ hidden }: { hidden: boolean }) {
  const actions = useQuickActions();
  const active = useCrossfadePaneActive();
  const narrow = useNarrowNavigation();
  if (!active || hidden || !actions.length) return null;
  return <Dock key={actions.map((action) => action.id).join(",")} narrow={narrow} actions={actions} />;
}

function Dock({ narrow, actions }: { narrow: boolean; actions: ReturnType<typeof useQuickActions> }) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const last = useRef(false);

  // 外壳预留了底栏插槽。只移动这个独立容器，卸载前归还原父节点。
  useLayoutEffect(() => {
    const node = root.current!;
    const parent = node.parentElement!;
    const slot = parent.closest(".shell-module-area")?.querySelector("[data-quick-dock]");
    if (!narrow || !slot) return;
    slot.appendChild(node);
    return () => { parent.appendChild(node); };
  }, [narrow]);

  useLayoutEffect(() => {
    if (!open) return;
    const panel = menu.current!;
    const items = panel.querySelectorAll("button");
    items[last.current ? items.length - 1 : 0]?.focus({ preventScroll: true });
    const dismiss = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
    };
  }, [open, narrow]);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div className="home-quick-anchor">
      <div ref={root} className="home-quick" onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        const key = event.key;
        if (open && (key === "Escape" || key === "Tab")) {
          if (key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
          }
          close();
          return;
        }
        if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
        event.preventDefault();
        last.current = key === "ArrowUp" || key === "End";
        if (!open) return setOpen(true);
        const items = Array.from(menu.current!.querySelectorAll("button"));
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const index = key === "Home" ? 0 : key === "End" ? items.length - 1 : (current + (key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
        items[index]?.focus();
      }}>
        <Button ref={trigger} variant="primary" data-testid="home-quick" aria-label="快捷操作" aria-haspopup="menu" aria-controls={id} aria-expanded={open}
          onClick={() => { last.current = false; setOpen(!open); }}>
          <Plus size={21} aria-hidden />
        </Button>
        <div id={id} role="menu" ref={menu} aria-label="快捷操作" inert={!open} aria-hidden={!open}>
          {actions.map((action) => {
            const Icon = icons[action.id];
            return (
              <Button key={action.id} role="menuitem" tabIndex={-1} variant="ghost" data-quick-action={action.id}
                onClick={() => {
                  close();
                  action.open(trigger.current ?? undefined);
                }}>
                <span aria-hidden className="home-quick-shape" />
                <span className="home-quick-label"><Icon size={16} aria-hidden />{action.label}</span>
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
