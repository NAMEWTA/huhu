import { useCrossfadePaneActive } from "@huhu/ui";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import type { createFilesDeps, ListedDirState } from "./filesDeps.js";

type FilesDeps = ReturnType<typeof createFilesDeps>;
type Projection = { deps: FilesDeps; version: string; showHidden: boolean; pending: boolean; token: number };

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
    setLoaded((previous) => {
      let next: Map<string, ListedDirState> | undefined;
      for (const dir of previous.keys()) {
        if (!affected(dir)) continue;
        next ??= new Map(previous);
        next.delete(dir);
      }
      return next ?? previous;
    });
  }
  return { token: retained?.token ?? 0, setToken, invalidate, mountExplorer };
}
