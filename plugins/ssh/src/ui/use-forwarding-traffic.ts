import { useContainingDialogActive, useCrossfadePaneActive } from "@huhu/ui";
import { refreshCapabilityRead, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef } from "react";
import { useSshDocumentVisible } from "./use-ssh-document-visible.js";

export const FORWARD_RULES = "ssh.forwarding.rules.list";
export const FORWARD_RUNS = "ssh.forwarding.runs.list";
export const SshTrafficSurface = createContext(true);

export function useTrafficVisible(shown: boolean) {
  const surface = useContext(SshTrafficSurface);
  const pane = useCrossfadePaneActive();
  const dialog = useContainingDialogActive();
  return useSshDocumentVisible(shown && surface && pane && dialog);
}

type Refresh = (options: { cancelRefetch: false; throwOnError: false }) => Promise<unknown>;
const current = { cancelRefetch: false, throwOnError: false } as const;

export function useForwardingTraffic(visible: boolean, running: boolean, runs: Refresh) {
  const engine = useEngine();
  const client = useQueryClient();
  const lease = useRef<AbortController | null>(null);
  const hidden = useRef(!visible);
  // Invalidate the visit in the commit phase, before a retired timer or event
  // can ask to read. Do not cancel a Query shared with another active observer.
  useLayoutEffect(() => {
    if (!visible) return;
    const next = new AbortController();
    lease.current = next;
    return () => {
      next.abort();
      if (lease.current === next) lease.current = null;
    };
  }, [visible, engine, client]);
  const reread = useCallback(
    (capability: typeof FORWARD_RULES | typeof FORWARD_RUNS) => {
      const active = lease.current;
      if (!active || active.signal.aborted) return;
      void refreshCapabilityRead(client, engine.vaultId, capability, {}, active.signal);
    },
    [client, engine],
  );
  useEngineEvents((event) => {
    if (!visible || event.type !== "entity.changed" || !("kind" in event.payload)) return;
    if (event.payload.kind === "ssh-forward") reread(FORWARD_RULES);
    if (event.payload.kind === "ssh-forward" || event.payload.kind === "ssh-forward-run") reread(FORWARD_RUNS);
  });
  useEffect(() => {
    if (!visible) {
      hidden.current = true;
      return;
    }
    // If old IO is still in flight, the real cache owner schedules one later
    // authoritative read. Its visibility lease is revoked by the next hide.
    if (hidden.current) {
      hidden.current = false;
      reread(FORWARD_RULES);
      reread(FORWARD_RUNS);
    }
  }, [visible, reread]);
  useEffect(() => {
    const owner = lease.current;
    if (!visible || !running || !owner) return;
    let retired = false;
    const live = () => !retired && !owner.signal.aborted;
    const poll = async () => {
      if (!live()) return;
      try {
        await runs(current);
      } finally {
        if (live()) timer = setTimeout(() => void poll(), 1000);
      }
    };
    let timer = setTimeout(() => void poll(), 1000);
    return () => {
      retired = true;
      clearTimeout(timer);
    };
  }, [visible, running, runs, engine, client]);
}
