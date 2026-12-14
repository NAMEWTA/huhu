import { FloatingActionMenu, useCrossfadePaneActive, useNarrowNavigation } from "@huhu/ui";
import { BookOpen, FilePlus, ListPlus, SquarePen } from "lucide-react";
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { StoreApi } from "zustand/vanilla";
import type { UiState } from "../state/ui-store.js";
import { useQuickActions, type QuickAction } from "../shell/QuickCapture.js";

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

  return (
    <div ref={anchor}>
      <div
        ref={root}
        className="shell-home-quick"
        onFocusCapture={(event) => {
          if (event.target instanceof HTMLElement) focused.current = event.target;
        }}
        onBlurCapture={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) focused.current = null;
        }}
      >
        <FloatingActionMenu
          label="快捷操作"
          triggerRef={trigger}
          data-testid="home-quick"
          items={actions.map((action) => ({ id: action.id, label: action.label, icon: icons[action.id], run: (button) => invoke(action, button) }))}
        />
      </div>
    </div>
  );
}
