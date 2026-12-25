import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { DirectoryFollowState } from "../shared/files.js";

const subscribe = (notify: () => void) => {
  document.addEventListener("visibilitychange", notify);
  return () => document.removeEventListener("visibilitychange", notify);
};
const noSubscription = () => () => {};
const visible = () => !document.hidden;
const serverVisible = () => false;

/** One serial observation chain per visible, connected file/terminal visit. */
export function useDirectoryFollowObservation(
  scope: object,
  enabled: boolean,
  read: (signal: AbortSignal) => Promise<DirectoryFollowState>,
) {
  const documentVisible = useSyncExternalStore(enabled ? subscribe : noSubscription, visible, serverVisible);
  const active = enabled && documentVisible;
  const owner = useMemo(() => ({ scope, read, active }), [scope, read, active]);
  const [observed, setObserved] = useState<{ owner: typeof owner; state: DirectoryFollowState }>();
  useEffect(() => {
    if (!owner.active) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const state = await owner.read(controller.signal);
        if (!controller.signal.aborted) setObserved({ owner, state });
      } catch {
        if (!controller.signal.aborted) setObserved(undefined);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(() => void poll(), 500);
      }
    };
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [owner]);
  return { owner, active, state: observed?.owner === owner ? observed.state : undefined };
}
