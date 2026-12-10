import { formatWebLocation, parseWebLocation, WEB_MODULE_ROUTES, type WebLocation, type WebModule } from "@huhu/contracts";
import { createContext, useContext, useLayoutEffect, useRef } from "react";
import type { StoreApi } from "zustand/vanilla";
import type { UiState } from "./ui-store.js";

const sections = new Set<WebModule>(["health", "gateway", "plugins", "settings", "ledger", "safe"]);
export function createBrowserNavigation(ui: StoreApi<UiState>, win: Window) {
  let current = parseWebLocation(win.location.pathname) ?? { module: "home" as const };
  let position = Number(win.history.state?.huhuPosition) || 0;
  let restoring = false;
  let generation = 0;
  let rollback: number | undefined;
  const listeners = new Map<WebModule, (target: string | null) => void>();
  function push(module: WebModule, target?: string) {
    const next: WebLocation = target ? { module, target } : { module };
    if (restoring || ui.getState().activeModule !== module || (current.module === module && current.target === next.target)) return;
    const url = new URL(win.location.href);
    url.pathname = formatWebLocation(next);
    if (module !== "automations") for (const key of ["automation-plan", "automation-vault", "occurrence-vault", "occurrence-plan", "occurrence-id"]) url.searchParams.delete(key);
    win.history.pushState({ ...win.history.state, huhuPosition: ++position }, "", url);
    current = next;
  }
  function apply() {
    if (sections.has(current.module)) ui.getState().setSection(current.module, current.target?.split("/")[0] ?? "");
    listeners.get(current.module)?.(current.target ?? null);
  }
  return {
    start() {
      win.history.replaceState({ ...win.history.state, huhuPosition: position }, "");
      restoring = true;
      try { apply(); } finally { restoring = false; }
      const unsubscribe = ui.subscribe((state, before) => {
        const module = WEB_MODULE_ROUTES.find(({ module }) => module === state.activeModule)?.module;
        if (module && (module !== before.activeModule || (sections.has(module) && state.sections[module] !== before.sections[module]))) {
          push(module, sections.has(module) ? state.sections[module] : undefined);
        }
      });
      const pop = async () => {
        const next = parseWebLocation(win.location.pathname);
        const index = Number(win.history.state?.huhuPosition) || 0;
        if (rollback === index) { rollback = undefined; return; }
        if (!next) return;
        const turn = ++generation;
        restoring = true;
        const allowed = await ui.getState().openModule(next.module, { guardCurrent: true, isCurrent: () => turn === generation, onOpen: () => {
          position = index;
          current = next;
          restoring = true;
          try { apply(); } finally { restoring = false; }
        } });
        if (turn === generation) restoring = false;
        if (!allowed && turn === generation && position !== index) { rollback = position; win.history.go(position - index); }
      };
      win.addEventListener("popstate", pop);
      return () => { ++generation; unsubscribe(); win.removeEventListener("popstate", pop); };
    },
    listen(module: WebModule, restore: (target: string | null) => void) {
      listeners.set(module, restore);
      if (current.module === module) restore(current.target ?? null);
      return () => { if (listeners.get(module) === restore) listeners.delete(module); };
    },
    push,
  };
}
export const BrowserNavigation = createContext<ReturnType<typeof createBrowserNavigation> | null>(null);

/** Subscribe only when the owning domain has the data needed to validate a locator. */
export function useWebSelection(module: WebModule, value: string | null, restore: (target: string | null) => void, ready = true) {
  const navigation = useContext(BrowserNavigation);
  const latest = useRef(restore);
  const previous = useRef(value);
  useLayoutEffect(() => { latest.current = restore; });
  useLayoutEffect(() => {
    if (!ready || !navigation) return;
    return navigation.listen(module, (target) => latest.current(target));
  }, [module, navigation, ready]);
  useLayoutEffect(() => {
    if (ready && previous.current !== value) navigation?.push(module, value ?? undefined);
    previous.current = value;
  }, [module, navigation, ready, value]);
}
