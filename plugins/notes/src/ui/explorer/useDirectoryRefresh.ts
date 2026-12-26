import { useCrossfadePaneActive } from "@huhu/ui";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { folderFileCounts, type createFilesDeps, type ListedDirState } from "./filesDeps.js";
import type { DisplayHidden } from "./displayRules.js";

type FilesDeps = ReturnType<typeof createFilesDeps>;
type Projection = { deps: FilesDeps; version: string; showHidden: boolean; pending: boolean; token: number };

type Affected = (dir: string) => boolean;
type Badge = { text: string; requested: boolean };

function discard<T>(previous: Map<string, T>, affected: Affected) {
  let next: Map<string, T> | undefined;
  for (const dir of previous.keys()) {
    if (!affected(dir)) continue;
    next ??= new Map(previous);
    next.delete(dir);
  }
  return next ?? previous;
}

// 暂显时文件树按目录替换已完成的列表。只保留数字，不能让旧目录项继续授权路径操作。
export function useFolderCounts(
  engine: object,
  generation: number,
  version: string | undefined,
  indexed: ReadonlyMap<string, number> | undefined,
  loaded: ReadonlyMap<string, ListedDirState>,
  rules: DisplayHidden,
  visible: ReadonlySet<string> | null,
  locale: string,
) {
  const [badges, setBadges] = useState(() => new Map<string, Badge>());
  // 折叠的目录不重列，直接跟随新规则。只有树实际发起的刷新才会保留原列表。
  const onListing = useCallback((dir: string) => {
    setBadges((current) => {
      const before = current.get(dir);
      return before && !before.requested ? new Map(current).set(dir, { ...before, requested: true }) : current;
    });
  }, []);
  useLayoutEffect(() => {
    setBadges((current) => (current.size ? new Map() : current));
  }, [engine, generation, version, visible]);
  const folderCount = useMemo(() => {
    const counts = folderFileCounts(indexed, loaded, rules, visible);
    return (dir: string) => {
      const before = badges.get(dir);
      const text = before?.requested && !loaded.has(dir) ? before.text : counts(dir);
      if (!text) return;
      const description = locale === "en" ? `${text} files including subfolders` : `${text} 个文件（含子目录）`;
      return { text, description };
    };
  }, [indexed, rules, loaded, locale, visible, badges]);

  function retainCounts() {
    const next = new Map<string, Badge>();
    for (const [dir, badge] of badges) {
      if (badge.requested && !loaded.has(dir)) next.set(dir, { text: badge.text, requested: false });
    }
    for (const dir of loaded.keys()) {
      const label = dir && folderCount(dir);
      if (label) next.set(dir, { text: label.text, requested: false });
    }
    setBadges(next);
  }

  function discardCounts(affected: Affected) {
    setBadges((current) => discard(current, affected));
  }
  return { folderCount, retainCounts, discardCounts, onListing };
}

export function useDirectoryRefresh(
  deps: FilesDeps,
  version: string | undefined,
  showHidden: boolean,
  setLoaded: Dispatch<SetStateAction<Map<string, ListedDirState>>>,
) {
  const active = useCrossfadePaneActive();
  const [projection, setProjection] = useState<Projection | null>(null);
  const retained = projection?.deps === deps ? projection : null;
  const mountExplorer = version !== undefined && (active || !!retained);

  // Settings may first send an opaque note change and then publish a new
  // rule version. The retained explorer needs only one refresh on return.
  useEffect(() => {
    if (!retained || version === undefined) {
      // A new tree already reads the root when mounted. Do not inherit a
      // positive token or deferred broadcast from the previous generation.
      if (retained) deps.invalidateDirectories([], false);
      setLoaded((previous) => (previous.size ? new Map() : previous));
      if (!active || version === undefined) {
        setProjection(null);
        return;
      }
      deps.resumeDirectories(true);
      setProjection({ deps, version, showHidden, pending: false, token: 0 });
      return;
    }
    const changed = retained.version !== version || retained.showHidden !== showHidden;
    if (changed) {
      setLoaded((previous) => (previous.size ? new Map() : previous));
      if (!active) deps.invalidateDirectories([], false);
    }
    if (active) deps.resumeDirectories(changed || retained.pending);
    if (changed || (active && retained.pending)) {
      setProjection({ deps, version, showHidden, pending: !active, token: retained.token + Number(active) });
    }
  }, [active, deps, version, showHidden, setLoaded, retained]);

  function setToken(update: (value: number) => number) {
    setProjection((current) => (current?.deps === deps ? { ...current, token: update(current.token) } : current));
  }

  function invalidate(paths: readonly string[]) {
    const affected = deps.invalidateDirectories(paths, active);
    setLoaded((previous) => discard(previous, affected));
    return affected;
  }
  return { token: retained?.token ?? 0, setToken, invalidate, mountExplorer };
}
