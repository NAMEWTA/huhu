import { useCrossfadePaneActive } from "@huhu/ui";
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { createFilesDeps, ListedDirState } from "./filesDeps.js";

export function useDirectoryRefresh(
  deps: ReturnType<typeof createFilesDeps>,
  version: string | undefined,
  showHidden: boolean,
  setLoaded: Dispatch<SetStateAction<Map<string, ListedDirState>>>,
) {
  const active = useCrossfadePaneActive();
  const [token, setToken] = useState(0);
  const projection = useRef<{ version: string | undefined; showHidden: boolean; pending: boolean } | null>(null);
  // Settings may first send an opaque note change and then publish a new
  // rule version. The retained explorer needs only one refresh on return.
  useEffect(() => {
    const previous = projection.current;
    if (!previous || previous.version !== version || previous.showHidden !== showHidden) {
      setLoaded(new Map());
      projection.current = { version, showHidden, pending: true };
      if (!active) deps.invalidateDirectories([], false);
    }
    if (!active || !projection.current) return;
    deps.resumeDirectories(projection.current.pending);
    if (projection.current.pending) setToken((t) => t + 1);
    projection.current.pending = false;
  }, [active, deps, version, showHidden, setLoaded]);

  function invalidate(paths: readonly string[]) {
    const affected = deps.invalidateDirectories(paths, active);
    setLoaded((previous) => {
      const next = new Map(previous);
      for (const dir of next.keys()) if (affected(dir)) next.delete(dir);
      return next;
    });
  }
  return { token, setToken, invalidate };
}
