import { randomUUID } from "node:crypto";
import { lstatSync } from "node:fs";
import { errors, type Plan, type PlanAvailability } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { fixedTerminalSettings, terminalPlanTarget } from "./terminal-plan.js";

const target = z.string().regex(/^[a-f0-9]{64}$/);
const grant = z.union([
  z.strictObject({ id: z.uuidv4(), target }),
  z.strictObject({ id: z.uuidv4(), rejectedTarget: target }),
]);
const plan = z.strictObject({ planId: z.uuidv4() });
const expected = plan.extend({ expectedRevision: z.uuidv4() });
const base = {
  plugin: "automations",
  exposable: false,
  defaultExposed: false,
  desktopOnly: true,
  risk: "high",
} as const;

export const terminalApprovalDescriptors = {
  review: defineCapabilityDescriptor({
    ...base,
    name: "automations.terminal.approval.review",
    scope: "read",
    title: "核对固定终端计划",
    description: "显示原计划修订、命令、工作区及本机批准状态。",
    input: plan,
    output: fixedTerminalSettings.extend({
      revision: z.uuidv4(),
      target,
      space: z.strictObject({ id: z.string(), revision: z.number().int(), root: z.string() }),
      approvalId: z.uuidv4().nullable(),
      approved: z.boolean(),
      rejected: z.boolean(),
    }),
  }),
  approve: defineCapabilityDescriptor({
    ...base,
    name: "automations.terminal.approval.approve",
    scope: "admin",
    title: "批准固定终端计划",
    description: "在本机批准所核对的计划修订和工作区。",
    input: expected.extend({ target, expectedApprovalId: z.uuidv4().nullable() }),
    output: z.strictObject({ approvalId: z.uuidv4() }),
  }),
  reject: defineCapabilityDescriptor({
    ...base,
    name: "automations.terminal.approval.reject",
    scope: "admin",
    title: "拒绝固定终端计划",
    description: "在本机拒绝所核对的命令与工作区，不允许执行。",
    input: expected.extend({ target, expectedApprovalId: z.uuidv4().nullable() }),
    output: z.strictObject({ approvalId: z.uuidv4() }),
  }),
  revoke: defineCapabilityDescriptor({
    ...base,
    name: "automations.terminal.approval.revoke",
    scope: "admin",
    title: "撤销固定终端计划批准",
    description: "撤销所选计划在本机的批准。",
    input: expected.extend({ expectedApprovalId: z.uuidv4() }),
    output: z.strictObject({ revoked: z.literal(true) }),
  }),
};

export interface LocalApprovalStore {
  root: string;
  vaultInstanceId: string;
}

export function registerTerminalApprovals(
  api: HuhuApi,
  store: LocalApprovalStore | undefined,
  readPlan: (id: string) => Plan | undefined,
) {
  const local = store && new VaultFiles(store.root, undefined, api.vault.files.readOnly);
  const approvalPath = (id: string) =>
    `terminal-plan-approvals/${store?.vaultInstanceId}/${plan.shape.planId.parse(id)}.json`;

  function original(id: string) {
    const result = readPlan(id);
    if (!result) throw errors.notFound("本机固定终端计划不存在");
    return result;
  }

  function read(id: string) {
    if (!local) return null;
    const file = approvalPath(id);
    const stat = lstatSync(local.abs(file), { throwIfNoEntry: false });
    if (!stat) return null;
    if (!stat.isFile()) throw errors.permissionDenied("本机批准不可用");
    const record = local.read(file);
    return (
      record && { grant: grant.nullable().parse(JSON.parse(record.bytes.toString("utf8"))), version: record.version }
    );
  }

  function assertDesktop(ctx: CapabilityContext) {
    if (ctx.caller !== "desktop" || ctx.delegatedBy) throw errors.permissionDenied("由桌面用户核对固定终端计划");
    ctx.signal.throwIfAborted();
    ctx.assertCapabilityCurrent?.();
  }

  async function change(
    ctx: CapabilityContext,
    input: { planId: string; expectedRevision: string; expectedApprovalId: string | null },
    next: z.infer<typeof grant> | null,
  ) {
    if (!local || api.vault.files.readOnly) throw errors.permissionDenied("本机批准不可写");
    const assertCurrent = () => {
      assertDesktop(ctx);
      const current = original(input.planId);
      if (
        current.revision !== input.expectedRevision ||
        (next && terminalPlanTarget(api, current).target !== ("target" in next ? next.target : next.rejectedTarget))
      )
        throw errors.versionConflict(current.revision);
    };
    assertCurrent();
    const file = approvalPath(input.planId);
    await local.withCommit([file], async (write) => {
      const prior = read(input.planId);
      if ((prior?.grant?.id ?? null) !== input.expectedApprovalId) throw errors.versionConflict(prior?.grant?.id ?? "");
      await write(file, Buffer.from(JSON.stringify(next) + "\n"), {
        expectedVersion: prior?.version ?? null,
        beforeCommit: assertCurrent,
      });
    });
    api.events.publish("entity.changed", {
      kind: "automation-plan",
      id: input.planId,
      planId: input.planId,
      sourcePlugin: "automations",
      op: "updated",
    });
  }

  function approved(plan: Plan) {
    const current = terminalPlanTarget(api, plan);
    const decision = read(plan.planId)?.grant;
    if (!decision || !("target" in decision) || decision.target !== current.target)
      throw errors.permissionDenied("固定终端计划尚未获得本机批准");
    return current;
  }

  api.defineCapability(
    bindCapability(terminalApprovalDescriptors.review, (ctx, { planId }) => {
      assertDesktop(ctx);
      const current = terminalPlanTarget(api, original(planId));
      const prior = read(planId)?.grant;
      return {
        ...current,
        approvalId: prior?.id ?? null,
        approved: !!prior && "target" in prior && prior.target === current.target,
        rejected: !!prior && "rejectedTarget" in prior && prior.rejectedTarget === current.target,
      };
    }),
  );
  api.defineCapability(
    bindCapability(terminalApprovalDescriptors.approve, async (ctx, input) => {
      const approvalId = randomUUID();
      await change(ctx, input, { id: approvalId, target: input.target });
      return { approvalId };
    }),
  );
  api.defineCapability(
    bindCapability(terminalApprovalDescriptors.reject, async (ctx, input) => {
      const approvalId = randomUUID();
      await change(ctx, input, { id: approvalId, rejectedTarget: input.target });
      return { approvalId };
    }),
  );
  api.defineCapability(
    bindCapability(terminalApprovalDescriptors.revoke, async (ctx, input) => {
      await change(ctx, input, null);
      return { revoked: true as const };
    }),
  );
  return {
    fixedPlanAvailability(plan: Plan): PlanAvailability {
      try {
        if (api.service("homecliTerminal")) {
          approved(plan);
          return { state: "ready" };
        }
      } catch {
        // An unavailable directory or a changed plan requires a new desktop review.
      }
      return { state: "blocked", reason: "needs-adjustment" };
    },
    approvedFixedPlan: (id: string) => approved(original(id)),
  };
}
