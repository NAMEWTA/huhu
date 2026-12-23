import {
  formatWebLocation,
  parseWebLocation,
  WEB_MODULE_ROUTES,
  type WebLocation,
  type WebModule,
} from "@huhu/contracts";
import { createContext, useContext, useLayoutEffect, useRef } from "react";
import type { StoreApi } from "zustand/vanilla";
import { onOpenRequest } from "./open-request.js";
import type { UiState } from "./ui-store.js";

const automationParams = [
  "automation-plan",
  "automation-vault",
  "occurrence-vault",
  "occurrence-plan",
  "occurrence-id",
];
const sections = new Set<WebModule>(["health", "gateway", "plugins", "settings", "ledger", "safe"]);
export function createBrowserNavigation(ui: StoreApi<UiState>, win: Window) {
  let current: WebLocation = parseWebLocation(win.location.pathname) ?? { module: "home" as const };
  const retained = new Map<WebModule, string | undefined>();
  retained.set(current.module, current.target);
  let committedUrl = new URL(win.location.href);
  let position = Number(win.history.state?.huhuPosition) || 0;
  let restoring = false;
  let generation = 0;
  let rollback: number | undefined;
  const listeners = new Map<WebModule, (target: string | null) => void>();
  function push(module: WebModule, target?: string) {
    const next: WebLocation = target ? { module, target } : { module };
    if (
      restoring ||
      ui.getState().activeModule !== module ||
      (current.module === module && current.target === next.target)
    )
      return;
    const url = new URL(win.location.href);
    url.pathname = formatWebLocation(next);
    // Domain links may update query parameters before asking the shell to navigate.
    // Restore the source entry before committing the destination so Back sees its own selection.
    if (win.location.search !== committedUrl.search) {
      const source = new URL(win.location.href);
      for (const key of automationParams) {
        const old = committedUrl.searchParams.get(key);
        if (old === null) source.searchParams.delete(key);
        else source.searchParams.set(key, old);
      }
      win.history.replaceState(win.history.state, "", source);
    }
    if (module !== "automations") for (const key of automationParams) url.searchParams.delete(key);
    win.history.pushState({ ...win.history.state, huhuPosition: ++position }, "", url);
    committedUrl = url;
    current = next;
    retained.set(module, target);
  }
  function apply(notify = true) {
    if (sections.has(current.module)) {
      const section = current.target?.split("/")[0] ?? "";
      if (ui.getState().sections[current.module] !== section) ui.getState().setSection(current.module, section);
    }
    if (notify) listeners.get(current.module)?.(current.target ?? null);
  }
  return {
    start() {
      win.history.replaceState({ ...win.history.state, huhuPosition: position }, "");
      restoring = true;
      try {
        apply(false);
      } finally {
        restoring = false;
      }
      // A cross-module request can be consumed by the parked Notes view before it
      // subscribes again. Restore the requested file, not the last tab from history.
      const stopOpen = onOpenRequest((request) => {
        if (request.kind === "path" && !request.folder && ui.getState().activeModule !== "notes")
          retained.set("notes", request.path);
      });
      const unsubscribe = ui.subscribe((state, before) => {
        const module = WEB_MODULE_ROUTES.find(({ module }) => module === state.activeModule)?.module;
        if (
          module &&
          (module !== before.activeModule ||
            (sections.has(module) && state.sections[module] !== before.sections[module]))
        ) {
          if (restoring) return;
          const section = state.sections[module];
          const last = retained.get(module);
          const incomingSource = module === "automations" && win.location.search !== committedUrl.search;
          const target = incomingSource
            ? undefined
            : module === before.activeModule || (section && last?.split("/")[0] !== section)
              ? section
              : last;
          push(module, target);
          if (module !== before.activeModule) listeners.get(module)?.(target ?? null);
        }
      });
      const pop = async () => {
        const next = parseWebLocation(win.location.pathname);
        const index = Number(win.history.state?.huhuPosition) || 0;
        if (rollback === index) {
          rollback = undefined;
          return;
        }
        if (!next) return;
        const turn = ++generation;
        restoring = true;
        const allowed = await ui.getState().openModule(next.module, {
          guardCurrent: true,
          isCurrent: () => turn === generation,
          onOpen: () => {
            committedUrl = new URL(win.location.href);
            position = index;
            current = next;
            retained.set(next.module, next.target);
            restoring = true;
            try {
              apply();
            } finally {
              restoring = false;
            }
          },
        });
        if (turn === generation) restoring = false;
        if (!allowed && turn === generation && position !== index) {
          rollback = position;
          win.history.go(position - index);
        }
      };
      win.addEventListener("popstate", pop);
      return () => {
        ++generation;
        stopOpen();
        unsubscribe();
        win.removeEventListener("popstate", pop);
      };
    },
    listen(module: WebModule, restore: (target: string | null) => void) {
      listeners.set(module, restore);
      if (current.module === module) restore(current.target ?? null);
      return () => {
        if (listeners.get(module) === restore) listeners.delete(module);
      };
    },
    push,
  };
}
export const BrowserNavigation = createContext<ReturnType<typeof createBrowserNavigation> | null>(null);

/** Subscribe only when the owning domain has the data needed to validate a locator. */
export function useWebSelection(
  module: WebModule,
  value: string | null,
  restore: (target: string | null) => void,
  ready = true,
) {
  const navigation = useContext(BrowserNavigation);
  const latest = useRef(restore);
  const previous = useRef(value);
  useLayoutEffect(() => {
    latest.current = restore;
  });
  useLayoutEffect(() => {
    if (!ready || !navigation) return;
    return navigation.listen(module, (target) => latest.current(target));
  }, [module, navigation, ready]);
  useLayoutEffect(() => {
    if (ready && previous.current !== value) navigation?.push(module, value ?? undefined);
    previous.current = value;
  }, [module, navigation, ready, value]);
}
