import { useCrossfadePaneActive } from "@huhu/ui";
import { useEffect, useLayoutEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import {
  folderFileCounts,
  projectFolder,
  type FolderProjection,
  type createFilesDeps,
  type ListedDirState,
} from "./filesDeps.js";
import type { DisplayHidden } from "./displayRules.js";

type FilesDeps = ReturnType<typeof createFilesDeps>;
type Projection = { deps: FilesDeps; version: string; showHidden: boolean; pending: boolean; token: number };

type Affected = (dir: string) => boolean;

function discard<T>(previous: Map<string, T>, affected: Affected) {
  let next: Map<string, T> | undefined;
  for (const dir of previous.keys()) {
    if (!affected(dir)) continue;
    next ??= new Map(previous);
    next.delete(dir);
  }
  return next ?? previous;
}

// 根目录或子树末页失败时，文件树保留整批旧行。已成功的子树独立更新父目录的汇总。
export function useFolderCounts(
  deps: FilesDeps,
  version: string | undefined,
  indexed: ReadonlyMap<string, number> | undefined,
  loaded: ReadonlyMap<string, ListedDirState>,
  rules: DisplayHidden,
  visible: ReadonlySet<string> | null,
  locale: string,
) {
  const [badges, setBadges] = useState(() => new Map<string, FolderProjection>());
  useLayoutEffect(() => {
    setBadges((current) => (current.size ? new Map() : current));
  }, [deps, version, visible]);
  const folderCount = useMemo(() => {
    const counts = folderFileCounts(indexed, loaded, rules, visible, badges);
    return (dir: string) => {
      const text = counts(dir);
      if (!text) return;
      const description = locale === "en" ? `${text} files including subfolders` : `${text} 个文件（含子目录）`;
      return { text, description };
    };
  }, [indexed, rules, loaded, locale, visible, badges]);

  function retainCounts() {
    const next = new Map<string, FolderProjection>();
    for (const dir of deps.expandedDirectories()) {
      const listing = loaded.get(dir);
      const previous = listing ? projectFolder(listing, rules, visible) : badges.get(dir);
      if (previous) next.set(dir, previous);
    }
    setBadges(next);
  }

  function discardCounts(affected: Affected) {
    setBadges((current) => discard(current, affected));
  }
  return { folderCount, retainCounts, discardCounts };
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
