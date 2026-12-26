import { errors, isWorkbenchCaller, type TaskDto, type TaskExecution, type TaskOrigin } from "@huhu/contracts";
import { type CapabilityContext } from "@huhu/kernel";
import { fingerprint } from "./dispatch-store.js";
import { ResponseActor } from "./response-actor.js";

/** 创建来源由受信的调用身份与传输会话决定。 */
export function originOf(caller: string, session?: CapabilityContext["session"]): TaskOrigin {
  if (isWorkbenchCaller(caller)) return { kind: "desktop" };
  if (caller.startsWith("plugin:")) {
    const id = caller.slice("plugin:".length);
    if (id === "automations") return { kind: "automation" };
    if (id === "homecli") return { kind: "session" };
    return { kind: "plugin", id };
  }
  return { kind: "external", caller: session ? "mcp" : caller };
}

export const isExternalTool = (caller: string) => caller === "cli" || caller === "mcp" || caller === "http";
export const isTaskToolCaller = (caller: string) => isWorkbenchCaller(caller) || isExternalTool(caller);

export function toolOwner({ caller, subject }: CapabilityContext, desktopOnly = false): string | undefined {
  if (desktopOnly ? caller === "desktop" : isWorkbenchCaller(caller)) return undefined;
  if (!isExternalTool(caller) || !subject) throw errors.permissionDenied("需要已认证的任务工具调用者");
  return fingerprint([caller, subject]);
}

export function responseActor(context: CapabilityContext): ResponseActor {
  return ResponseActor.parse({
    caller: context.caller,
    subject: context.subject ?? context.caller,
    owner: toolOwner(context),
  });
}
export function agentWriteResult(caller: string, task: TaskDto, includesAgentInput = task.type === "agent"): TaskDto {
  if (!isExternalTool(caller) || !includesAgentInput) return task;
  return { ...task, body: "", comments: [], references: [] };
}

export const validateWorkspaceWriteSelection = (
  c: CapabilityContext,
  execution: TaskExecution | null | undefined,
  previous?: TaskExecution | null,
) => {
  if (execution?.profile === "workspace-write") {
    if (execution.provider !== "codex" || (execution.target && execution.target.mode !== "new"))
      throw errors.invalidInput("工作区写入只支持受控 Codex 新会话");
    if (c.caller !== "desktop" && JSON.stringify(execution) !== JSON.stringify(previous))
      throw errors.permissionDenied("需要在本机桌面选择工作区写入 profile");
  }
};

export const fence = (context: CapabilityContext) => () => {
  context.signal.throwIfAborted();
  context.assertCapabilityCurrent?.();
};
