import { useMemo, useSyncExternalStore } from "react";
import type { ModuleContribution } from "../contributions.js";

const localChange = "huhu:plugin-order";
const empty: readonly string[] = [];

// This is a view preference. It never changes activation, dependency or permission order.
export function usePluginOrder(vaultId?: string) {
  const store = useMemo(() => {
    const key = "huhu.plugin-order." + vaultId;
    const read = () => {
      try {
        const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
        if (Array.isArray(value) && value.every((id) => typeof id === "string")) return [...new Set<string>(value)];
      } catch {
        /* Storage can be blocked or cleared independently of the Vault. */
      }
      return empty;
    };
    let value = read();
    const subscribe = (notify: () => void) => {
      function refresh(event: Event) {
        if (event instanceof StorageEvent) {
          if (event.key !== null && event.key !== key) return;
          value = read();
        } else {
          const detail = (event as CustomEvent<{ key: string; ids: readonly string[] }>).detail;
          if (detail?.key !== key) return;
          value = detail.ids;
        }
        notify();
      }
      window.addEventListener("storage", refresh);
      window.addEventListener(localChange, refresh);
      return () => {
        window.removeEventListener("storage", refresh);
        window.removeEventListener(localChange, refresh);
      };
    };
    function save(ids: string[]) {
      let saved = true;
      try {
        window.localStorage.setItem(key, JSON.stringify(ids));
      } catch {
        saved = false;
      }
      window.dispatchEvent(new CustomEvent(localChange, { detail: { key, ids } }));
      return saved;
    }
    return { subscribe, get: () => value, save };
  }, [vaultId]);
  const order = useSyncExternalStore(store.subscribe, store.get, () => empty);
  return { order, save: store.save };
}

export function sortPlugins<T>(values: readonly T[], order: readonly string[], id: (value: T) => string) {
  const ranks = new Map(order.map((key, index) => [key, index]));
  return [...values].sort((a, b) => (ranks.get(id(a)) ?? order.length) - (ranks.get(id(b)) ?? order.length));
}

// Filtered-out plugins retain their exact slots, including disabled entries.
export function mergePluginOrder(all: readonly string[], visible: readonly string[]) {
  const moved = new Set(visible);
  let index = 0;
  return all.map((id) => (moved.has(id) ? visible[index++]! : id));
}

export function railGroups(modules: readonly ModuleContribution[], order: readonly string[]) {
  const pinned = modules.filter((m) => m.plugin === "kernel" && m.group !== "system");
  const plugins = sortPlugins(
    modules.filter((m) => m.plugin !== "kernel"),
    order,
    (m) => m.plugin,
  );
  return { main: [...pinned, ...plugins], system: modules.filter((m) => m.plugin === "kernel" && m.group === "system") };
}
