import { useCrossfadePaneActive } from "@huhu/ui";
import { checkTaskDetailLeave } from "./detail-draft.js";
import { registerExitParticipant, type ExitRequest, useEngine, type ModuleProps } from "@huhu/workbench";
import { useLayoutEffect } from "react";
import { hasPendingQuickDraft } from "./task-drafts.js";

export function useTaskModuleSession(registerLeaveGuard: ModuleProps["registerLeaveGuard"]) {
  const engine = useEngine();
  const { endpoint, connectionGeneration } = engine;
  const owner =
    endpoint.host.kind === "browser"
      ? [endpoint.vaultId, endpoint.host.draftScopeId, endpoint.host.sessionId]
      : [endpoint.vaultId, connectionGeneration];
  const active = useCrossfadePaneActive();
  useLayoutEffect(() => {
    if (!active) return;
    const leave = (request: ExitRequest) => checkTaskDetailLeave(engine, request);
    const off = registerExitParticipant(leave);
    const offModule = registerLeaveGuard?.((request) => !hasPendingQuickDraft(engine) && leave(request));
    return () => {
      off();
      offModule?.();
    };
  }, [active, engine, registerLeaveGuard]);
  return { owner, active };
}
