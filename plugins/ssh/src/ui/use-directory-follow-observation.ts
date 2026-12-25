import { useEffect, useMemo, useState } from "react";
import { useSshDocumentVisible } from "./use-ssh-document-visible.js";
import type { DirectoryFollowState } from "../shared/files.js";

/** One serial observation chain per visible, connected file/terminal visit. */
export function useDirectoryFollowObservation(
  scope: object,
  enabled: boolean,
  read: (signal: AbortSignal) => Promise<DirectoryFollowState>,
) {
  const active = useSshDocumentVisible(enabled);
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
