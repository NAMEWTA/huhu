import { useContainingDialogActive, useCrossfadePaneActive } from "@huhu/ui";
import { useEngineEvents } from "@huhu/workbench";
import { createContext, useContext, useEffect, useRef } from "react";
import { useSshDocumentVisible } from "./use-ssh-document-visible.js";

export const SshTrafficSurface = createContext(true);

export function useTrafficVisible(shown: boolean) {
  const surface = useContext(SshTrafficSurface);
  const pane = useCrossfadePaneActive();
  const dialog = useContainingDialogActive();
  return useSshDocumentVisible(shown && surface && pane && dialog);
}

type Refresh = (options: { cancelRefetch: false; throwOnError: false }) => Promise<unknown>;
const current = { cancelRefetch: false, throwOnError: false } as const;

export function useForwardingTraffic(visible: boolean, running: boolean, rules: Refresh, runs: Refresh) {
  const hidden = useRef(!visible);
  useEngineEvents((event) => {
    if (!visible || event.type !== "entity.changed" || !("kind" in event.payload)) return;
    if (event.payload.kind === "ssh-forward") void rules(current);
    if (event.payload.kind === "ssh-forward" || event.payload.kind === "ssh-forward-run") void runs(current);
  });
  useEffect(() => {
    if (!visible) {
      hidden.current = true;
      return;
    }
    // A previously stopped tunnel might have started while this retained tab was hidden.
    if (hidden.current) {
      hidden.current = false;
      void rules(current);
      void runs(current);
    }
  }, [visible, rules, runs]);
  useEffect(() => {
    if (!visible || !running) return;
    let retired = false;
    const poll = async () => {
      try {
        await runs(current);
      } finally {
        if (!retired) timer = setTimeout(() => void poll(), 1000);
      }
    };
    let timer = setTimeout(() => void poll(), 1000);
    return () => {
      retired = true;
      clearTimeout(timer);
    };
  }, [visible, running, runs]);
}
