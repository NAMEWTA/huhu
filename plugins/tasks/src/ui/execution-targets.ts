import type { TaskExecution, TaskHistorySelection } from "@huhu/contracts";
import { agentById, dispatchTargetReason } from "@huhu/plugin-homecli/shared";
import { useCapability, useEngine } from "@huhu/workbench";

type DispatchTarget = {
  mode: "new" | "existing" | "resume";
  provider: string;
  sessionId?: string;
  nativeSessionId?: string;
  history?: TaskHistorySelection;
  historyTitle?: string;
  available: boolean;
  reason: string | null;
};

export function waitingTarget(reason: string | null) {
  return reason === "input_owned" || reason === "binding_unverified" || reason === "history_writer_busy";
}

type Selection = Omit<TaskExecution, "target"> & { target?: TaskExecution["target"] | null };

export function useExecutionTargets(taskId: string | undefined, selection: Selection | null, enabled = true) {
  const { spaceId, provider, model, effort, fast, profile, target } = selection ?? {};
  const desktop = useEngine().endpoint?.host?.kind === "desktop";
  const checkMachine = desktop && enabled && !!spaceId && !spaceId.startsWith("space-task");
  const remote = useCapability<{ id: string; machineId: string }[]>(
    "homecli.workspaces.list",
    {},
    { enabled: checkMachine },
  );
  const machineId = checkMachine ? remote.data?.find((space) => space.id === spaceId)?.machineId : undefined;
  const machines = useCapability<{ machines: { id: string }[] }>("homecli.machines.list", {}, { enabled: !!machineId });
  const removed =
    machineId && (machines.error || (machines.data && !machines.data.machines.some(({ id }) => id === machineId)));
  const query = useCapability<DispatchTarget[]>(
    "tasks.dispatch.targets",
    {
      spaceId,
      taskId,
      profile,
      provider: provider ?? undefined,
      model: model ?? undefined,
      effort: effort ?? undefined,
      fast,
      mode: target?.mode ?? "new",
    },
    { enabled: !!spaceId && enabled && !removed },
  );
  const selected = query.data?.find((row) => {
    if (provider && row.provider !== provider) return false;
    if (target?.mode === "existing") return row.mode === "existing" && row.sessionId === target.sessionId;
    if (target?.mode === "resume")
      return (
        row.mode === "resume" &&
        row.nativeSessionId === target.nativeSessionId &&
        !!row.history &&
        JSON.stringify(row.history) === JSON.stringify(target.history)
      );
    return row.mode === "new" && row.provider === provider;
  });
  const option = agentById(provider ?? "")?.options.models?.find((item) => item.id === model);
  let issue: string | null = null;
  if (spaceId && enabled) {
    if (removed) issue = "远端机器已删除或无法核对，请重新选择工作目录。";
    else if (query.error)
      issue = spaceId.startsWith("space-task")
        ? "临时目录授权已失效，请在原机器重新选择。"
        : "无法核对工作目录或机器，请重新选择。";
    else if ((model && !option) || (effort && !option?.efforts.includes(effort)) || (fast && !option?.fast))
      issue = "所选模型或推理选项已失效，请重新选择。";
    else if (query.data && (provider || target?.mode === "existing")) {
      if (!selected)
        issue =
          target?.mode === "resume" ? "原生历史已变化或不可用，请重新选择。" : "原会话或 CLI 已不可用，请重新选择。";
      else if (!selected.available && !waitingTarget(selected.reason)) issue = dispatchTargetReason(selected.reason);
    }
  }
  const newTargets =
    enabled && spaceId && !removed && !query.error ? (query.data ?? []).filter((row) => row.mode === "new") : [];
  return { ...query, issue, selected, newTargets };
}
