import { useCallback, useState } from "react";
import { NO_FILTER, type TaskFilter } from "./task-lists.js";

/** 仅界面偏好：分类筛选与树折叠按 Vault 隔离，左栏收起按设备保存。存储不可用时只在本次会话内有效。 */
export const filterStorageKey = (vaultId: string) => `huhu.tasks.filter.${vaultId}`;
export const treeStorageKey = (vaultId: string) => `huhu.tasks.tree.${vaultId}`;
export const SIDEBAR_STORAGE_KEY = "huhu.tasks.sidebar-hidden";

function storage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

function readJson(key: string): unknown {
  try {
    return JSON.parse(storage()?.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    storage()?.setItem(key, JSON.stringify(value));
  } catch {
    /* 仅界面偏好 */
  }
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];

export function readFilter(vaultId: string): TaskFilter {
  const stored = readJson(filterStorageKey(vaultId));
  if (typeof stored !== "object" || stored === null) return NO_FILTER;
  const record = stored as Record<string, unknown>;
  return {
    folders: strings(record["folders"]),
    type: record["type"] === "human" || record["type"] === "agent" ? record["type"] : "",
    tags: strings(record["tags"]),
  };
}

export function useStoredFilter(vaultId: string) {
  const [filter, setFilter] = useState(() => readFilter(vaultId));
  const update = useCallback(
    (next: TaskFilter) => {
      setFilter(next);
      writeJson(filterStorageKey(vaultId), next);
    },
    [vaultId],
  );
  return [filter, update] as const;
}

/** 已折叠的分类 ID；虚拟根用 "@root"。 */
export function useStoredCollapsed(vaultId: string) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(strings(readJson(treeStorageKey(vaultId)))),
  );
  const update = useCallback(
    (next: ReadonlySet<string>) => {
      setCollapsed(next);
      writeJson(treeStorageKey(vaultId), [...next]);
    },
    [vaultId],
  );
  return [collapsed, update] as const;
}

export function useStoredSidebarHidden() {
  const [hidden, setHidden] = useState(() => readJson(SIDEBAR_STORAGE_KEY) === true);
  const update = useCallback((next: boolean) => {
    setHidden(next);
    writeJson(SIDEBAR_STORAGE_KEY, next);
  }, []);
  return [hidden, update] as const;
}
