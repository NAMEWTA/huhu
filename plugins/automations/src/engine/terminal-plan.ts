import { createHash } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import {
  AUTOMATIONS_HOST_SERVICE,
  DOMAIN_AUTOMATION_ACTIONS,
  errors,
  type ActionDefinition,
  type AutomationInspectResult,
  type AutomationPlanHost,
  type Plan,
  type PlanRef,
} from "@huhu/contracts";
import type { HuhuApi } from "@huhu/kernel";
import { filesystemIdentity } from "@huhu/vault";
import { z } from "zod";

export const fixedTerminalSettings = z.strictObject({
  command: z
    .string()
    .min(1)
    .max(4000)
    .refine((value) => value.trim().length > 0 && !value.includes("\0")),
  shell: z.enum(["default", "bash", "zsh", "sh", "powershell", "cmd"]),
});
const skip = { kind: "skip" } as const;
const definition: ActionDefinition = {
  actionId: DOMAIN_AUTOMATION_ACTIONS.terminal,
  version: "1",
  title: "固定终端命令",
  description: "在本机批准的工作区运行固定命令",
  triggers: ["once", "interval", "calendar", "cron"],
  fields: [
    { path: "params.command", label: "命令", kind: "text", required: true, nullable: false, sensitive: true },
    {
      path: "params.shell",
      label: "Shell",
      kind: "enum",
      required: true,
      nullable: false,
      choices: fixedTerminalSettings.shape.shell.options.map((value) => ({ value, label: value })),
    },
  ],
  selectors: [{ selectorId: "space", kind: "space", label: "本机工作区" }],
  targetSelectorId: "space",
  missed: { allowed: [skip], default: skip },
  overlap: "skip",
  redeliver: "never",
  runWhenPaused: false,
  externalUse: "none",
  workbenchUse: "desktop",
  operations: ["update", "pause", "resume", "runNow", "delete"],
};

type Space = { id: string; revision: number; root: string };
type SpaceService = { spaces: { list(): Space[]; validateForLaunch(id: string, revision: number): Space } };
type TerminalLaunch = z.infer<typeof fixedTerminalSettings> & {
  provider: "shell";
  requestId: string;
  spaceId: string;
  spaceRevision: number;
  cwd: string;
};
type TerminalService = { launch(input: TerminalLaunch, signal: AbortSignal): Promise<{ id: string }> };

function findSpace(api: HuhuApi, id: string) {
  const spaces = api.service<SpaceService>("homecli")?.spaces;
  if (!spaces) return undefined;
  const listed = spaces.list().find((space) => space.id === id);
  return listed && spaces.validateForLaunch(id, listed.revision);
}

export function terminalPlanTarget(api: HuhuApi, plan: Plan) {
  if (
    plan.actionId !== definition.actionId ||
    plan.retiredAt ||
    plan.source.plugin !== "automations" ||
    plan.managementKind !== "user" ||
    plan.createdBy[1] !== "desktop" ||
    plan.createdVia !== "centre" ||
    plan.target.kind !== "space" ||
    plan.owner.scope !== "device" ||
    plan.owner.vaultId !== api.vault.vaultId
  )
    throw errors.permissionDenied("本机固定终端计划");
  const input = fixedTerminalSettings.parse(plan.params);
  const space = findSpace(api, plan.target.id);
  if (!space) throw errors.permissionDenied("计划的工作区不可用");
  const root = realpathSync.native(space.root);
  const stat = statSync(root, { bigint: true });
  const identity = filesystemIdentity(stat);
  if (!stat.isDirectory() || !identity) throw errors.permissionDenied("计划工作区的本机目录身份不可核对");
  const target = createHash("sha256")
    .update(
      JSON.stringify([
        "terminal-plan",
        api.vault.vaultId,
        plan.owner.machineId,
        plan.planId,
        plan.revision,
        input.shell,
        input.command,
        space.id,
        space.revision,
        space.root,
        root,
        identity,
        String(stat.birthtimeNs),
      ]),
    )
    .digest("hex");
  return { revision: plan.revision, ...input, space: { id: space.id, revision: space.revision, root }, target };
}

const session = z.object({
  id: z.string().min(1),
  requestId: z.string(),
  provider: z.literal("shell"),
  state: z.enum(["launching", "running", "exited", "failed", "unknown"]),
  exitCode: z.number().nullable().optional(),
});
const requestIdFor = (operationRef: string) => `plan-terminal-${operationRef}`;

export function registerTerminalPlan(
  api: HuhuApi,
  approvedTarget: (planId: string) => ReturnType<typeof terminalPlanTarget>,
) {
  const inspect = async (
    operationRef: string,
    signal: AbortSignal,
    expectedId?: string,
  ): Promise<AutomationInspectResult> => {
    const requestId = requestIdFor(operationRef);
    const unknown = { kind: "unknown", reason: "terminal-launch-unconfirmed" } as const;
    const sessions = (await api.call("homecli.sessions.list", {}, { signal })) as { requestId: string }[];
    const matching = sessions.filter((entry) => entry.requestId === requestId);
    if (matching.length !== 1) return unknown;
    const original = session.safeParse(matching[0]);
    if (!original.success || (expectedId && original.data.id !== expectedId)) return unknown;
    // HomeCLI reconciles its persisted requests against Core. Read the resulting
    // record through the existing scoped capability without acquiring execution privileges.
    const { id, state: outcome, exitCode } = original.data;
    if (outcome === "unknown" || outcome === "launching" || (outcome === "exited" && typeof exitCode !== "number"))
      return unknown;
    const status = outcome === "running" ? "accepted" : outcome === "failed" || exitCode !== 0 ? "failed" : "completed";
    return {
      kind: "accepted",
      effect: {
        state: status,
        operationRef,
        domainRef: { kind: "homecli-session", id },
        safeSummary: "本机固定终端：" + outcome,
      },
    };
  };
  api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, (host) =>
    host.registerAction(definition, {
      verifyObject: (_selector, target, principal) => {
        if (principal.actingPlugin || !["desktop", "scheduler"].includes(principal.identity[1])) return "forbidden";
        try {
          return findSpace(api, target.id) ? "allowed" : "not-owned";
        } catch {
          return "not-owned";
        }
      },
      validatePlan: ({ params }) =>
        fixedTerminalSettings.safeParse(params).success
          ? []
          : [{ path: "params.command", reason: "invalid", message: "请输入固定命令和明确的 Shell" }],
      preflight: async () => ({ kind: "ready", safeSummary: "在本机已批准的工作区执行固定命令" }),
      async execute({ target, params }, { occurrence, signal, assertAdmissible }) {
        const { plan, operationRef } = occurrence;
        const unavailable = {
          state: "failed",
          reason: "terminal-approval-unavailable",
          operationRef,
          domainRef: null,
          safeSummary: "本机固定终端批准已失效",
        } as const;
        let approved: ReturnType<typeof terminalPlanTarget>;
        try {
          approved = approvedTarget(plan.planId);
          assertAdmissible();
        } catch {
          return unavailable;
        }
        if (!matchesApprovedTerminal(plan, approved, target.id, params)) return unavailable;
        const terminal = api.service<TerminalService>("homecliTerminal");
        if (!terminal) return unavailable;
        let id: string | undefined;
        try {
          ({ id } = await terminal.launch(
            {
              provider: "shell",
              requestId: requestIdFor(operationRef),
              spaceId: approved.space.id,
              spaceRevision: approved.space.revision,
              cwd: approved.space.root,
              command: approved.command,
              shell: approved.shell,
            },
            signal,
          ));
        } catch {
          // A missing reply is not evidence that Core failed to start the command.
        }
        const receipt = await inspect(operationRef, signal, id);
        return receipt.kind === "accepted"
          ? receipt.effect
          : { state: "unknown", operationRef, domainRef: null, safeSummary: "等待核对原终端启动" };
      },
      inspect: (operationRef, { signal }) => inspect(operationRef, signal),
    }),
  );
}

function matchesApprovedTerminal(
  plan: PlanRef,
  approval: ReturnType<typeof terminalPlanTarget>,
  spaceId: string,
  params: unknown,
) {
  const selected = fixedTerminalSettings.safeParse(params);
  return (
    selected.success &&
    plan.revision === approval.revision &&
    spaceId === approval.space.id &&
    selected.data.command === approval.command &&
    selected.data.shell === approval.shell
  );
}
