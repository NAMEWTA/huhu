import {
  AUTOMATIONS_HOST_SERVICE,
  PlanMutationResultSchema,
  PlanOperationInputSchema,
  errors,
  isHuhuError,
  isWorkbenchCaller,
  type ActionDefinition,
  type AutomationActionReceipt,
  type AutomationObjectRef,
  type AutomationPlanHost,
  type PlanFieldError,
  type PlanMissedPolicy,
  type PlanParams,
} from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import type { openMailAccounts } from "./accounts.js";
import { uuid } from "./draft-content.js";
import type { Draft, MailDrafts } from "./drafts.js";
import type { MailOutbox } from "./outbox.js";
import { operationIdFor, recipientsOf } from "./outbox-storage.js";

const draftKind = "mail-draft";
const actionId = "mail.draft.send";
const windowMinutes = z.int().min(1).max(1440);
const confirmedInput = z.strictObject({ draftId: uuid, confirmedRevision: uuid, sendWindowMinutes: windowMinutes });
const sendWindow = (minutes: number): PlanMissedPolicy => ({
  kind: "bounded-window",
  windowMinutes: minutes,
  limit: 1,
});
const maximumWindow = sendWindow(1440);
const required = { required: true, nullable: false };

const sendAction: ActionDefinition = {
  actionId,
  version: "1",
  title: "定时发送草稿",
  description: "在有效窗口内发送用户已确认的草稿版本。",
  triggers: ["once"],
  fields: [
    {
      ...required,
      path: "params.draftId",
      kind: "text",
      label: "草稿 ID",
      fixedReason: "草稿由创建计划时选择",
      inputOnCreate: true,
    },
    {
      ...required,
      path: "params.confirmedRevision",
      kind: "text",
      label: "已确认的草稿版本",
      fixedReason: "修改草稿后须从草稿页重新确认",
      inputOnCreate: true,
    },
    {
      ...required,
      path: "params.sendWindowMinutes",
      kind: "number",
      label: "有效发送窗口（分钟）",
      min: 1,
      max: 1440,
      step: 1,
    },
  ],
  selectors: [{ selectorId: draftKind, kind: draftKind, label: "邮件草稿" }],
  targetSelectorId: draftKind,
  missed: { allowed: [maximumWindow], default: maximumWindow },
  overlap: "skip",
  redeliver: "never",
  externalUse: "none",
  workbenchUse: "desktop-and-web",
  operations: ["update", "pause", "resume", "delete"],
};

const draftChoice = z.strictObject({
  draftId: uuid,
  revision: uuid,
  subject: z.string(),
  sender: z.string(),
  recipientCount: z.int().nonnegative(),
  recipientSummary: z.string(),
});

export const draftAutomationDescriptors = {
  choices: defineCapabilityDescriptor({
    name: "mail.drafts.automationChoices",
    plugin: "mail",
    exposable: false,
    defaultExposed: false,
    scope: "read",
    risk: "normal",
    title: "查看可定时发送的草稿",
    description: "返回用于确认的草稿版本、发件账户和脱敏收件人信息。",
    input: z.strictObject({ draftId: uuid.optional() }),
    output: z.strictObject({ drafts: z.array(draftChoice) }),
  }),
  reconfirm: defineCapabilityDescriptor({
    name: "mail.drafts.reconfirmSchedule",
    plugin: "mail",
    exposable: false,
    defaultExposed: false,
    scope: "write",
    risk: "high",
    idempotency: "handler",
    title: "重新确认定时发送的草稿版本",
    description: "同一草稿更新后，按原计划修订明确确认新版，并可调整计划时间。",
    input: PlanOperationInputSchema.extend({
      draftId: uuid,
      confirmedRevision: uuid,
      scheduledFor: z.iso.datetime().optional(),
    }),
    output: PlanMutationResultSchema,
  }),
};

function maskAddress(address: string): string {
  const [local, domain] = address.split("@");
  if (!local || !domain) return "已遮蔽";
  return `${local.slice(0, 1)}***@${domain.slice(0, 1)}***`;
}

function choiceFor(draft: Draft, sender: string): z.infer<typeof draftChoice> {
  const recipients = recipientsOf(draft);
  const masked = recipients.slice(0, 3).map(maskAddress).join("、");
  return {
    draftId: draft.draftId,
    revision: draft.revision,
    subject: draft.subject.slice(0, 200),
    sender: maskAddress(sender),
    recipientCount: recipients.length,
    recipientSummary: recipients.length ? `${masked}（共 ${recipients.length} 位）` : "无收件人",
  };
}

export function registerMailDraftAutomation(
  api: HuhuApi,
  accounts: ReturnType<typeof openMailAccounts> | undefined,
  drafts: MailDrafts,
  outbox: MailOutbox,
) {
  let host: AutomationPlanHost | undefined;
  const draftObject = (id: string): AutomationObjectRef => ({ kind: draftKind, id });
  const draftWithSender = (draft: Draft | null) => {
    if (!draft?.accountId || !recipientsOf(draft).length) return null;
    const sender = accounts?.visibleDefinition(draft.accountId)?.definition;
    if (!sender?.settings.smtpEnabled || sender.oauth?.graphSend === false) return null;
    return { draft, sender };
  };

  function validatePlan({ target, params }: { target: AutomationObjectRef; params: PlanParams }): PlanFieldError[] {
    const confirmed = confirmedInput.safeParse(params);
    if (!confirmed.success) {
      return confirmed.error.issues.map((issue) => ({
        path: issue.path.length ? `params.${String(issue.path[0])}` : "params",
        reason: "invalid",
        message: "定时发送需要草稿、确认版本及 1–1440 分钟的有效窗口。",
      }));
    }
    if (target.kind !== draftKind || target.id !== confirmed.data.draftId)
      return [{ path: "params.draftId", reason: "not-owned", message: "计划必须绑定同一封草稿。" }];
    const draft = drafts.get(target.id);
    if (!draft) return [{ path: "target", reason: "invalid", message: "草稿已删除或不可用。" }];
    if (draft.revision !== confirmed.data.confirmedRevision) {
      return [{ path: "params.confirmedRevision", reason: "invalid", message: "草稿版本已变化，请确认当前版本。" }];
    }
    return draftWithSender(draft)
      ? []
      : [{ path: "target", reason: "invalid", message: "请选择可用的发件账户并添加收件人。" }];
  }

  async function preflight(target: AutomationObjectRef, params: PlanParams, signal: AbortSignal) {
    const confirmed = confirmedInput.parse(params);
    const draft = drafts.get(target.id);
    if (!draft || target.kind !== draftKind || target.id !== confirmed.draftId)
      return { kind: "skipped" as const, reason: "draft-unavailable" };
    if (draft.revision !== confirmed.confirmedRevision)
      return { kind: "skipped" as const, reason: "draft-revision-changed" };
    const selection = draftWithSender(draft);
    if (!selection) return { kind: "skipped" as const, reason: "sender-or-recipients-unavailable" };
    const account = (await accounts?.list())?.find(({ accountId }) => accountId === draft.accountId);
    signal.throwIfAborted();
    if (!account || account.authState["account-password"] !== "configured")
      return { kind: "skipped" as const, reason: "credentials-unavailable" };
    const confirmation = choiceFor(draft, selection.sender.settings.email);
    return {
      kind: "ready" as const,
      safeSummary: `发件账户 ${confirmation.sender}，主题 ${confirmation.subject || "（无主题）"}，收件人 ${confirmation.recipientSummary}`,
    };
  }

  const submissionReceipt = (operationId: string): AutomationActionReceipt => ({
    state: "accepted",
    operationRef: operationId,
    domainRef: { kind: "mail-outbox", id: operationId },
    safeSummary: "已登记投递，正在核对送达结果",
  });

  api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, (service, binding) => {
    service.registerAction(sendAction, {
      verifyObject: (selector, target) =>
        selector.kind === draftKind && target.kind === draftKind && !!drafts.get(target.id) ? "allowed" : "invalid",
      validatePlan,
      operationRef: ({ params }) => {
        const { draftId, confirmedRevision } = confirmedInput.parse(params);
        return operationIdFor(draftId, confirmedRevision);
      },
      missedPolicy: ({ params }) => sendWindow(confirmedInput.parse(params).sendWindowMinutes),
      preflight: ({ target, params }, { signal }) => preflight(target, params, signal),
      async execute({ target, params }, { occurrence, signal, assertAdmissible }) {
        const { draftId, confirmedRevision } = confirmedInput.parse(params);
        const operationId = operationIdFor(draftId, confirmedRevision);
        if (operationId !== occurrence.operationRef) throw errors.invalidInput("定时发送缺少原投递引用。");
        const skipped = (reason: string) => ({
          state: "completed" as const,
          outcome: "skipped" as const,
          reason,
          operationRef: operationId,
          domainRef: null,
          safeSummary: "草稿未提交，请核对草稿版本与发件账户。",
        });
        const eligible = await preflight(target, params, signal);
        if (eligible.kind === "skipped") return skipped(eligible.reason);
        try {
          assertAdmissible();
          const submitted = await outbox.submit(
            { draftId, expectedRevision: confirmedRevision },
            signal,
            assertAdmissible,
          );
          return submissionReceipt(submitted.operationId);
        } catch (error) {
          signal.throwIfAborted();
          const evidence = outbox.inspectScheduled(operationId);
          if (evidence.registered) return submissionReceipt(operationId);
          if (isHuhuError(error)) {
            if (error.code === "VERSION_CONFLICT") return skipped("draft-or-plan-revision-changed");
            if (error.code === "NOT_FOUND") return skipped("draft-or-sender-unavailable");
            if (error.code === "INVALID_INPUT") return skipped("draft-not-ready-for-delivery");
          }
          throw error;
        }
      },
      async inspect(operationId, { signal }) {
        signal.throwIfAborted();
        try {
          const record = outbox.inspectScheduled(operationId);
          if (!record.registered) return { kind: "confirmed-not-accepted", reason: "outbox-not-registered" };
          if (!record.delivery) return { kind: "unknown", reason: "outbox-evidence-unavailable" };
          const { delivery } = record;
          const effect = submissionReceipt(operationId);
          if (delivery.state === "sending") return { kind: "accepted", effect };
          const counts = { accepted: 0, "not-delivered": 0, unknown: 0 };
          for (const recipient of delivery.recipients) counts[recipient.state]++;
          return {
            kind: "accepted",
            effect: {
              ...effect,
              state:
                delivery.state === "accepted"
                  ? "completed"
                  : delivery.state === "partially-accepted"
                    ? "partial"
                    : delivery.state === "not-delivered"
                      ? "failed"
                      : "unknown",
              safeSummary: `已投递 ${counts.accepted} 位，确认未投递 ${counts["not-delivered"]} 位，待核实 ${counts.unknown} 位`,
            },
          };
        } catch {
          return { kind: "unknown", reason: "outbox-status-unavailable" };
        }
      },
    });
    host = service;
    binding.signal.addEventListener(
      "abort",
      () => {
        if (host === service) host = undefined;
      },
      { once: true },
    );
  });

  api.defineCapability(
    bindCapability(draftAutomationDescriptors.choices, ({ caller }, { draftId }) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied(draftAutomationDescriptors.choices.name);
      const ids = draftId ? [draftId] : drafts.list().map((draft) => draft.draftId);
      return {
        drafts: ids.flatMap((id) => {
          const item = draftWithSender(drafts.get(id));
          return item ? [choiceFor(item.draft, item.sender.settings.email)] : [];
        }),
      };
    }),
  );
  api.defineCapability(
    bindCapability(
      draftAutomationDescriptors.reconfirm,
      async (context, { draftId, confirmedRevision, scheduledFor, ...operation }) => {
        if (!isWorkbenchCaller(context.caller))
          throw errors.permissionDenied(draftAutomationDescriptors.reconfirm.name);
        if (!host) return { outcome: "not-accepted", error: { kind: "unavailable" } } as const;
        return host.updateUser(
          {
            ...operation,
            patch: {
              "params.confirmedRevision": confirmedRevision,
              ...(scheduledFor !== undefined && { "trigger.at": scheduledFor }),
            },
          },
          { ...context, caller: context.caller },
          { confirmedFields: ["params.confirmedRevision"], expectedTarget: draftObject(draftId) },
        );
      },
    ),
  );
}
