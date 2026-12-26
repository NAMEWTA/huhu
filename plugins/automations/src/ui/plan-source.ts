import {
  requestAutomationSource,
  requestOpenAgentSession,
  requestOpenTask,
  type useEngine,
  captureTransientIntentSource,
  type ModuleProps,
} from "@huhu/workbench";
import { type AutomationPlanDetail } from "@huhu/workbench/automation-plan-fields";
import { useLayoutEffect, useRef, useState } from "react";

export function usePlanSource({
  engine,
  active,
  id,
  available,
  beforeLeave,
  onNavigate,
}: {
  engine: ReturnType<typeof useEngine>;
  active: boolean;
  id: string | null;
  available: boolean;
  beforeLeave: (() => Promise<boolean>) | undefined;
  onNavigate: ModuleProps["onNavigate"];
}) {
  const [sourceError, setSourceError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    setSourceError("");
    return () => pending.current?.abort();
  }, [engine, active, id, available]);
  async function openSource(plan: AutomationPlanDetail, remember: () => void) {
    if (!active || !available || !onNavigate || id !== plan.planId) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    const { plugin, object } = plan.source;
    const intent = captureTransientIntentSource(engine, plugin);
    setSourceError("");
    const deny = () => {
      if (!signal.aborted) setSourceError("原计划或来源已变化，无法打开。请重新读取计划。");
    };
    try {
      if (beforeLeave && !(await beforeLeave())) return;
      if (signal.aborted || !intent.canDeliver()) return deny();
      const fresh = await engine.call<AutomationPlanDetail | null>(
        "automations.plans.read",
        { planId: plan.planId },
        { signal },
      );
      if (
        signal.aborted ||
        !intent.canDeliver() ||
        !fresh ||
        fresh.planId !== plan.planId ||
        fresh.revision !== plan.revision ||
        fresh.state === "retired" ||
        fresh.source.plugin !== plugin ||
        fresh.source.object.kind !== object.kind ||
        fresh.source.object.id !== object.id ||
        (fresh.availability.state === "blocked" &&
          !["read-only", "needs-adjustment", "domain-conflict"].includes(fresh.availability.reason))
      )
        return deny();
      if (plugin === "homecli" && object.kind === "homecli-observation" && !object.id.startsWith("[")) {
        const sessions = await engine.call<{ id: string; spaceId: string }[]>("homecli.sessions.list", {}, { signal });
        if (signal.aborted || !intent.canDeliver()) return deny();
        const session = sessions.find((s) => s.id === object.id);
        if (!session) return deny();
        remember();
        requestOpenAgentSession({ vaultId: engine.vaultId, spaceId: session.spaceId, sessionId: session.id });
        onNavigate("homecli");
        return;
      }
      remember();
      if (plugin === "tasks" && object.kind === "task") requestOpenTask(object.id);
      else requestAutomationSource(engine, fresh);
      if (plugin === "versioning") onNavigate("settings", "versioning");
      else if (plugin === "ledger") onNavigate("ledger", "recurring");
      else onNavigate(plugin === "kernel" ? "home" : plugin);
    } catch {
      deny();
    }
  }
  return { sourceError, setSourceError, openSource };
}
