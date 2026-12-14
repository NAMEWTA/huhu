import { Button, useCrossfadePaneActive, useNarrowNavigation } from "@huhu/ui";
import { BookOpen, FilePlus, ListPlus, Plus, SquarePen } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { StoreApi } from "zustand/vanilla";
import type { UiState } from "../state/ui-store.js";
import { useQuickActions, type QuickAction } from "../shell/QuickCapture.js";
import { useQuickMotion } from "./quick-motion.js";

const icons = { "inbox.capture": SquarePen, "tasks.new": ListPlus, "notes.new": FilePlus, "ledger.record": BookOpen };

// Commands navigate before mounting their own native form. Track only the first dialog
// focused in that destination, and let the normal leave guard decide whether we can return.
function followForm(ui: StoreApi<UiState>, id: QuickAction["id"], restore: RefObject<boolean>) {
  const destination = id.split(".")[0]!;
  const controller = new AbortController();
  const { signal } = controller;
  const stop = () => controller.abort();
  const off = ui.subscribe(({ activeModule, openTabs }) => {
    if (activeModule !== destination || !openTabs.includes("home")) stop();
  });
  signal.addEventListener("abort", off);
  function onFocus(event: FocusEvent) {
    const dialog = event.target instanceof Element ? event.target.closest("dialog[open]") : null;
    if (!dialog?.querySelector("form") || !dialog.closest(`[data-pane="${destination}"]`)) return;
    document.removeEventListener("focusin", onFocus, true);
    document.removeEventListener("pointerdown", stop, true);
    document.removeEventListener("keydown", stop, true);
    dialog.addEventListener(
      "close",
      () => {
        stop();
        const state = ui.getState();
        if (state.activeModule !== destination || !state.openTabs.includes("home") || document.querySelector("dialog[open]")) return;
        void state.openModule("home", {
          onOpen: () => {
            restore.current = true;
          },
        });
      },
      { signal, once: true },
    );
  }
  // A missing prerequisite (for example, no ledger yet) may leave the page without a form.
  document.addEventListener("focusin", onFocus, { capture: true, signal });
  document.addEventListener("pointerdown", stop, { capture: true, signal });
  document.addEventListener("keydown", stop, { capture: true, signal });
  return stop;
}

export function HomeQuickActions({ hidden, ui, restore }: { hidden: boolean; ui: StoreApi<UiState>; restore: RefObject<boolean> }) {
  const actions = useQuickActions();
  const active = useCrossfadePaneActive();
  const narrow = useNarrowNavigation();
  const stop = useRef<(() => void) | null>(null);
  useLayoutEffect(() => () => stop.current?.(), []);
  function invoke(action: QuickAction, trigger: HTMLButtonElement) {
    stop.current?.();
    if (action.id !== "inbox.capture") stop.current = followForm(ui, action.id, restore);
    action.open(trigger);
  }
  if (!active || hidden || !actions.length) return null;
  return <Dock key={actions.map((action) => action.id).join(",")} narrow={narrow} actions={actions} restore={restore} invoke={invoke} />;
}

function Dock({ narrow, actions, restore, invoke }: { narrow: boolean; restore: RefObject<boolean>; actions: readonly QuickAction[]; invoke(action: QuickAction, trigger: HTMLButtonElement): void }) {
  const anchor = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const selection = useRef(0);
  const focused = useRef<HTMLElement | null>(null);

  // The shell slot and the home pane share a React root. Move the same subtree, including
  // the dialog invoker, and return it to its own wrapper before React removes the wrapper.
  useLayoutEffect(() => {
    const parent = anchor.current!;
    const node = root.current!;
    return () => {
      if (node.contains(document.activeElement) && parent.closest("[data-layer=active]")) restore.current = true;
      if (node.parentElement !== parent) parent.appendChild(node);
    };
  }, [restore]);

  useLayoutEffect(() => {
    const parent = anchor.current!;
    const node = root.current!;
    const slot = narrow && parent.closest(".shell-module-area")?.querySelector("[data-quick-dock]");
    const target = slot || parent;
    if (node.parentElement !== target) {
      const current = focused.current;
      target.appendChild(node);
      if (current && !current.closest("[inert]") && document.activeElement === document.body) current.focus();
    }
    if (restore.current) {
      restore.current = false;
      if (!document.querySelector("dialog[open]")) trigger.current?.focus({ preventScroll: true });
    }
  }, [narrow, restore]);

  useLayoutEffect(() => {
    if (!open) return;
    const panel = menu.current!;
    panel.querySelectorAll("button")[selection.current]?.focus();
    const dismiss = (event: Event) => {
      if (root.current?.contains(event.target as Node)) return;
      if (event.type === "pointerdown" && panel.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true });
      focused.current = null;
      setOpen(false);
    };
    const blur = () => {
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    window.addEventListener("blur", blur);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
      window.removeEventListener("blur", blur);
    };
  }, [open]);

  useQuickMotion(trigger, menu, open);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div ref={anchor} className="home-quick-anchor">
      <div
        ref={root}
        className="home-quick"
        onFocusCapture={(event) => {
          if (event.target instanceof HTMLElement) focused.current = event.target;
        }}
        onBlurCapture={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) focused.current = null;
        }}
        onKeyDown={(event) => {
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
          event.stopPropagation();
          const items = Array.from(menu.current!.querySelectorAll("button"));
          const current = items.indexOf(document.activeElement as HTMLButtonElement);
          const last = key === "ArrowUp" || key === "End";
          if (!open || current === -1 || key === "Home" || key === "End") selection.current = last ? items.length - 1 : 0;
          else selection.current = (current + (last ? -1 : 1) + items.length) % items.length;
          if (!open) setOpen(true);
          else items[selection.current]?.focus();
        }}
      >
        <Button
          ref={trigger}
          variant="primary"
          data-testid="home-quick"
          aria-label="快捷操作"
          aria-haspopup="menu"
          aria-controls={id}
          aria-expanded={open}
          onClick={() => {
            selection.current = 0;
            if (open) close();
            else setOpen(true);
          }}
        >
          <Plus size={21} aria-hidden />
        </Button>
        <div id={id} role="menu" ref={menu} aria-label="快捷操作" inert={!open} aria-hidden={!open}>
          {actions.map((action) => {
            const Icon = icons[action.id];
            return (
              <Button
                key={action.id}
                role="menuitem"
                tabIndex={-1}
                variant="ghost"
                data-quick-action={action.id}
                onPointerMove={(event) => {
                  if (open && event.pointerType === "mouse" && !event.buttons) event.currentTarget.focus({ preventScroll: true });
                }}
                onClick={() => {
                  if (!open || !trigger.current) return;
                  close();
                  invoke(action, trigger.current);
                }}
              >
                <span aria-hidden className="home-quick-shape" />
                <span className="home-quick-label">
                  <Icon size={16} aria-hidden />
                  {action.label}
                </span>
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
