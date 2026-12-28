import {
  ARCHIVE_ROOT,
  archiveSegments,
  formatWebLocation,
  parseWebLocation,
  WEB_MODULE_ROUTES,
  type WebLocation,
  type WebModule,
} from "@huhu/contracts";
import { showWorkbenchFeedback } from "@huhu/ui";
import { createContext, useContext, useLayoutEffect, useRef } from "react";
import type { StoreApi } from "zustand/vanilla";
import { automationParams } from "./automation-navigation.js";
import { onOpenRequest } from "./open-request.js";
import type { UiState } from "./ui-store.js";

const sections = new Set<WebModule>(["health", "gateway", "plugins", "settings", "ledger", "safe"]);
export function createBrowserNavigation(ui: StoreApi<UiState>, win: Window) {
  let current: WebLocation = parseWebLocation(win.location.pathname) ?? { module: "home" as const };
  const retained = new Map<WebModule, string | undefined>();
  retained.set(current.module, current.target);
  let committedUrl = new URL(win.location.href);
  let position = Number(win.history.state?.huhuPosition) || 0;
  let restoring = false;
  let restoringModule: WebModule | undefined;
  let applyingRestoredSection = false;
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
  function apply(notify = true, location = current) {
    if (sections.has(location.module)) {
      const section = location.target?.split("/")[0] ?? "";
      if (ui.getState().sections[location.module] !== section) {
        applyingRestoredSection = true;
        try {
          ui.getState().setSection(location.module, section);
        } finally {
          applyingRestoredSection = false;
        }
      }
    }
    if (notify) listeners.get(location.module)?.(location.target ?? null);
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
        if (request.kind !== "path" || ui.getState().activeModule === "notes") return;
        if (!request.folder) {
          retained.set("notes", request.path);
          return;
        }
        // The Notes owner represents a managed archive record by its actual
        // index.md tab. Ledger supplies the record's folder DTO. Preserve this
        // exact route before parked Notes resubscribes; never invent a file for
        // an arbitrary user folder, archive type or archive home.
        const parts = archiveSegments(request.path);
        if (parts?.length === 2) retained.set("notes", ARCHIVE_ROOT + "/" + parts.join("/") + "/index.md");
      });
      const unsubscribe = ui.subscribe((state, before) => {
        const module = WEB_MODULE_ROUTES.find(({ module }) => module === state.activeModule)?.module;
        if (
          module &&
          (module !== before.activeModule ||
            (sections.has(module) && state.sections[module] !== before.sections[module]))
        ) {
          if (restoring) {
            // A real newer module or section selection supersedes the pending
            // Back/Forward admission. Ignore only the old route's own commit
            // and its synchronous restoration of its recorded section.
            if (applyingRestoredSection || (module === restoringModule && module !== before.activeModule)) return;
            ++generation;
            restoring = false;
            restoringModule = undefined;
            position = Number(win.history.state?.huhuPosition) || 0;
            committedUrl = new URL(win.location.href);
          }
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
        const restored = parseWebLocation(win.location.pathname);
        const index = Number(win.history.state?.huhuPosition) || 0;
        if (rollback === index) {
          rollback = undefined;
          return;
        }
        if (!restored) return;
        const next = restored;
        const turn = ++generation;
        const requestedUrl = new URL(win.location.href);
        const source = ui.getState().activeModule;
        let applying = false;
        restoring = true;
        restoringModule = next.module;
        const ownsRoute = () => turn === generation && win.location.href === requestedUrl.href;
        function restorePrevious() {
          if (!ownsRoute() || ui.getState().activeModule !== source) return;
          if (position !== index) {
            rollback = position;
            win.history.go(position - index);
          } else if (win.location.href !== committedUrl.href) {
            win.history.replaceState(win.history.state, "", committedUrl);
          }
        }
        function recordActualModule() {
          if (!ownsRoute() || ui.getState().activeModule !== next.module || (source === next.module && !applying))
            return false;
          // The actual shell module may already have changed while a route
          // callback failed or the original pop was superseded by a direct
          // selection of the same module. No unconfirmed locator is committed.
          const fallback: WebLocation = { module: next.module };
          const url = new URL(win.location.href);
          url.pathname = formatWebLocation(fallback);
          for (const key of automationParams) url.searchParams.delete(key);
          win.history.replaceState({ ...win.history.state, huhuPosition: index }, "", url);
          current = fallback;
          committedUrl = url;
          position = index;
          retained.delete(next.module);
          return true;
        }
        try {
          const allowed = await ui.getState().openModule(next.module, {
            guardCurrent: true,
            isCurrent: () => turn === generation,
            onOpen: () => {
              applying = true;
              apply(true, next);
              if (turn !== generation) return;
              committedUrl = new URL(win.location.href);
              position = index;
              current = next;
              retained.set(next.module, next.target);
            },
          });
          if (!allowed && !recordActualModule()) restorePrevious();
        } catch {
          if (turn === generation) {
            if (!recordActualModule()) restorePrevious();
            showWorkbenchFeedback("无法恢复网页位置，已保留当前工作台。", "error");
          }
          // A rejected, superseded Back/Forward attempt has no authority to
          // roll back the newer navigation or announce its obsolete result.
        } finally {
          if (turn === generation) {
            restoring = false;
            restoringModule = undefined;
          }
        }
      };
      win.addEventListener("popstate", pop);
      return () => {
        ++generation;
        restoring = false;
        restoringModule = undefined;
        stopOpen();
        unsubscribe();
        win.removeEventListener("popstate", pop);
      };
    },
    // Only the admitted location can inform initial read order. A pending
    // popstate has not passed the module's leave guard yet.
    currentTarget(module: WebModule) {
      return current.module === module ? current.target : undefined;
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
