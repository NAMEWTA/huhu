import { realpathSync, statSync } from "node:fs";
import path from "node:path";
import { HuhuError, errors } from "@huhu/contracts";
import {
  historyProfileKey,
  isValidNativeId,
  isWithin,
  nativeHistoryCandidates,
  nativeHistorySourceMatches,
} from "./history/scanner.js";
import { prepareCodexHistory } from "./history/codex-fork.js";
import { shellCommand, shellProgram } from "../shared/shell.js";
import { launchHash } from "./launch-binding.js";
import { verifyLocalCheckout } from "./project-worktrees.js";
import type { ControlledPlan } from "./controlled-provider.js";
import { mergeLaunchEnvironment, type AgentEnvironmentSelection } from "./launch-environment.js";
import { localDrivePath, type LaunchInput, type SessionsDeps } from "./session-record.js";

// Core 0.1.19 on Windows fails at 259 UTF-16 code units, including with an extended path.
const MAX_WINDOWS_CORE_CWD = 258;
export function launchDirectory(root: string, cwd: string | undefined): string {
  if (cwd === undefined) return root;
  if (path.isAbsolute(cwd)) {
    try {
      const explicit = realpathSync(cwd);
      if (isWithin(localDrivePath(realpathSync(root)), localDrivePath(explicit)) && statSync(explicit).isDirectory())
        return explicit;
    } catch {
      // 不存在或不可访问。
    }
  }
  throw errors.invalidInput("启动目录必须是 Space 内现有的绝对目录");
}

export async function prepareLaunch(
  d: SessionsDeps,
  input: Omit<LaunchInput, "requestId">,
  newPiId?: string,
  historyCandidates?: ReadonlyMap<string, string | null>,
  signal = d.signal,
) {
  const space = d.spaces.validateForLaunch(input.spaceId, input.spaceRevision);
  if (
    space.id.startsWith("space-task") &&
    (input.profile === "workspace-write" || input.checkoutRoot || (input.cwd && input.cwd !== space.root))
  ) {
    throw errors.permissionDenied("临时目录仅允许在原目录只读执行");
  }
  // cmd.exe 把盘符的扩展路径当作 UNC。常规长度的本机路径可用普通盘符形式启动。
  if (!input.history && input.checkoutRoot && input.cwd !== undefined && input.cwd !== input.checkoutRoot)
    throw errors.invalidInput("启动目录与所选工作树不一致");
  const checkout = input.checkoutRoot
    ? (await verifyLocalCheckout(space.root, input.checkoutRoot, signal)).root
    : space.root;
  const directory = launchDirectory(checkout, input.cwd);
  const cwd = localDrivePath(directory);
  if (process.platform === "win32" && cwd.length > MAX_WINDOWS_CORE_CWD) {
    throw new HuhuError("INVALID_INPUT", "Windows 上的 Herdr Core 无法在此长度的工作目录中启动，请选择较短的目录", {
      details: { stage: "cwd", reason: "windows_cwd_too_long", maxLength: MAX_WINDOWS_CORE_CWD },
    });
  }
  if (input.resumeSessionId !== undefined && !isValidNativeId(input.resumeSessionId))
    throw errors.invalidInput("会话 id 无效");
  let argv: string[] | undefined;
  let env: Record<string, string> | undefined;
  let nativeSessionId: string | undefined;
  let controlled: ControlledPlan | undefined;
  let codexHistory: ReturnType<typeof prepareCodexHistory> | undefined;
  const history = input.history;
  if (history && !currentHistorySource(input, cwd, historyCandidates))
    throw errors.notFound("原生会话来源已变化或标识不唯一，请重新选择");
  if (input.profile === "workspace-write" && !input.controlled)
    throw errors.permissionDenied("当前 Provider 不支持受控工作区写入");
  if (input.controlled) {
    const driver = d.drivers?.get(input.controlled);
    if (
      !driver ||
      input.provider !== driver.provider ||
      !driver.modes.includes(history ? "resume" : "new") ||
      (input.provider !== "codex" && (input.profile === "workspace-write" || input.taskMcp || history)) ||
      input.prompt !== undefined ||
      input.resumeSessionId !== undefined ||
      input.command !== undefined ||
      input.env !== undefined ||
      input.environment ||
      (history && (!input.resumeDispatchId || history.mode !== "resume"))
    )
      throw errors.invalidInput("受控会话启动来源无效");
    const approval = input.profile === "workspace-write" ? d.spaces.dispatchWriteApproval(space) : undefined;
    if (input.profile === "workspace-write" && (!approval || cwd !== approval.root || history)) {
      throw new HuhuError("PERMISSION_DENIED", "当前工作区版本尚未批准 Agent 写入", {
        details: { reason: "workspace_write_approval_required" },
      });
    }
    controlled = await driver.prepare(input, approval);
  } else if (input.template) {
    if (input.provider !== "shell" || input.environment || input.command !== undefined)
      throw errors.invalidInput("HC 模板的启动方式无效");
    argv = [input.template];
  } else if (input.command !== undefined) {
    if (input.provider !== "shell") throw errors.invalidInput("command 只能与终端（shell）一起用");
    argv = shellCommand(input.shell ?? "default", input.command);
    if (input.env && Object.keys(input.env).length > 0) env = input.env;
  } else if (input.provider === "shell" && input.shell && input.shell !== "default") {
    argv = [shellProgram(input.shell)];
  } else if (input.provider !== "shell") {
    const r = await d.resolve({
      agentId: input.provider,
      mode: "interactive",
      model: input.model,
      effort: input.effort,
      fast: input.fast,
      prompt: input.prompt,
      args: input.args,
      resume: input.resumeSessionId,
      history: input.history,
      newPiId,
    });
    argv = [r.command, ...r.argv];
    env = Object.keys(r.env).length > 0 ? r.env : undefined;
    nativeSessionId = r.nativeSessionId;
    if (history && (input.provider === "claude" || input.provider === "codex" || input.provider === "agy")) {
      if (env?.[historyProfileKey(input.provider)] !== history.profile)
        throw errors.invalidInput("原生历史资料目录未绑定");
      if (input.provider === "codex") {
        if (!d.codexHistoryRuntime || !history.file || !history.profile)
          throw errors.invalidInput("本机 Codex 历史启动程序不可用");
        codexHistory = prepareCodexHistory(
          argv,
          { file: history.file, profile: history.profile, nativeId: history.nativeId, cwd, mode: history.mode },
          d.codexHistoryRuntime,
        );
      }
    }
  }
  return { space, cwd, checkoutRoot: localDrivePath(checkout), argv, env, controlled, nativeSessionId, codexHistory };
}

export function currentHistorySource(
  input: Pick<LaunchInput, "provider" | "history">,
  cwd: string,
  candidates?: ReadonlyMap<string, string | null>,
): boolean {
  const { provider, history } = input;
  if (!history?.file || (provider !== "pi" && provider !== "claude" && provider !== "codex" && provider !== "agy"))
    return false;
  if (provider !== "pi" && (!history.profile || !history.sourceCwd || localDrivePath(history.sourceCwd) !== cwd))
    return false;
  const source = {
    provider,
    file: history.file,
    nativeSessionId: history.nativeId,
    historyId: history.sourceId,
    revision: history.revision,
    cwd: history.sourceCwd ?? cwd,
  };
  if (provider === "claude" && history.mode === "fork") {
    const candidates = nativeHistoryCandidates(provider, history.profile!);
    return (
      !!candidates &&
      !!history.forkId &&
      !candidates.has(history.forkId.toLowerCase()) &&
      nativeHistorySourceMatches(source, history.profile, candidates)
    );
  }
  return nativeHistorySourceMatches(source, history.profile, candidates);
}

export function prepareEnvironment(
  d: SessionsDeps,
  input: LaunchInput,
  selection: AgentEnvironmentSelection,
  prepared: Awaited<ReturnType<typeof prepareLaunch>>,
) {
  if (!d.environmentProfile || input.controlled || input.command !== undefined || input.env !== undefined)
    throw errors.invalidInput("当前启动方式无法使用启动环境");
  const profile = d.environmentProfile(selection, input.provider);
  const env = mergeLaunchEnvironment(
    prepared.env,
    Object.fromEntries(profile.ordinary.map(({ name, value }) => [name, value])),
  );
  return {
    env,
    hash: launchHash({
      selection,
      provider: input.provider,
      cwd: prepared.cwd,
      argv: prepared.argv,
      names: Object.keys(env).sort(),
    }),
  };
}

export function rejectDispatchEnvironment(): never {
  throw errors.invalidInput("受控派遣暂不支持额外环境变量", { reason: "dispatch_environment_unavailable" });
}

export function configurationId(prepared: Awaited<ReturnType<typeof prepareLaunch>>): string {
  const controlled = prepared.controlled;
  const { dispatchId: _dispatchId, ...source } = controlled?.resume ?? {};
  return launchHash({
    machineId: prepared.space.machineId,
    ...(prepared.space.id.startsWith("space-task") && {
      taskSpace: [prepared.space.id, prepared.space.revision, "read-only"],
    }),
    cwd: prepared.cwd,
    argv: prepared.argv,
    controlled: controlled?.resume ? { ...controlled, resume: source } : controlled,
    envNames: Object.keys(prepared.env ?? {}).sort(),
  });
}
