import { useEngine, type EngineClient } from "@huhu/workbench";
import { useLayoutEffect, type RefObject } from "react";
import type { WorkspaceRun } from "../shared/workspace.js";
import { lastWorkspace } from "./device-preferences.js";
import { startupForClient, restoredRuns } from "./startup-preferences.js";

export function SshStartup({
  started,
  capture,
}: {
  started: RefObject<EngineClient | undefined>;
  capture(current: () => boolean): () => boolean;
}) {
  const engine = useEngine();
  useLayoutEffect(() => {
    if (started.current === engine) return;
    const controller = new AbortController();
    const { signal } = controller;
    const current = capture(() => !signal.aborted && started.current !== engine);
    async function start() {
      if (!current()) return;
      const { hostIds, restore } = startupForClient(engine);
      const pending =
        restore === "manual"
          ? []
          : await engine.call<WorkspaceRun[]>("ssh.workspace.runs.list", {}, { signal }).catch(() => []);
      if (!current()) return;
      const restored = restoredRuns(restore, pending, lastWorkspace(engine.vaultId));
      const restoredHosts = new Set(restored.flatMap(({ panes }) => panes.map(({ hostId }) => hostId)));
      // Only a cancelled read may be tried again. Never replay a write with an unknown outcome.
      started.current = engine;
      await Promise.allSettled([
        ...restored.map(({ id }) => engine.call("ssh.workspace.runs.reconnect", { id }, { write: true })),
        ...hostIds
          .filter((hostId) => !restoredHosts.has(hostId))
          .map((hostId) => engine.call("ssh.connect", { hostId, background: true }, { write: true })),
      ]);
    }
    void Promise.resolve().then(start);
    return () => controller.abort();
  }, [capture, engine, started]);
  return null;
}
