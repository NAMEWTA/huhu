import { Button, useCrossfadePaneActive } from "@huhu/ui";
import {
  automationPlanEntry,
  captureTransientIntentSource,
  useEngine,
  useModuleIcons,
  type ModuleProps,
} from "@huhu/workbench";
import { useLayoutEffect, useRef } from "react";
import { leaveTaskDetail } from "./detail-draft.js";
import type { Reminder } from "./task-reminder-operations.js";

type Plan = Pick<Reminder, "planId" | "revision">;

/** 详情结算和工作台准入都可能等待。仅在原任务和计划仍有效时，由工作台提交地址。 */
export function useTaskPlanNavigation(taskId: string, plan: Plan | undefined, onNavigate: ModuleProps["onNavigate"]) {
  const engine = useEngine();
  const modules = useModuleIcons();
  const active = useCrossfadePaneActive();
  const available = !!onNavigate && !!modules.automations;
  const request = useRef(0);
  useLayoutEffect(
    () => () => {
      request.current++;
    },
    [engine, engine.connectionGeneration, taskId, plan?.planId, plan?.revision, active, available],
  );
  if (!available || !onNavigate) return undefined;
  return () => {
    if (!active) return;
    const turn = ++request.current;
    const source = captureTransientIntentSource(engine, "tasks");
    const target = captureTransientIntentSource(engine, "automations");
    const isCurrent = () => turn === request.current && source.canDeliver() && target.canDeliver();
    leaveTaskDetail(engine, () => {
      if (!isCurrent()) return;
      if (plan) onNavigate("automations", undefined, automationPlanEntry(engine.vaultId, plan.planId, isCurrent));
      else onNavigate("automations");
    });
  };
}

export function TaskPlanLink({
  taskId,
  plan,
  onNavigate,
  label,
}: {
  taskId: string;
  plan: Plan;
  onNavigate: ModuleProps["onNavigate"];
  label: string;
}) {
  const navigate = useTaskPlanNavigation(taskId, plan, onNavigate);
  return navigate ? <Button onClick={navigate}>{label}</Button> : null;
}
