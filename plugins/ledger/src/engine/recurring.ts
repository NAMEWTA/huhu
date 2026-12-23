import {
  AUTOMATIONS_HOST_SERVICE,
  DOMAIN_AUTOMATION_ACTIONS,
  errors,
  isHuhuError,
  ledgerBusinessDate,
  type ActionDefinition,
  type AutomationObjectRef,
  type AutomationPlanHost,
  type PlanSchedule,
} from "@huhu/contracts";
import { automationIntentId, canonicalJson, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import type { z } from "zod";
import {
  recurringPlanId,
  type EditRecurringCalendar,
  type OpenRecurring,
  type RecurringList,
  type RecurringPeriod,
  type RecurringPreview,
  type RecurringRow,
  type RecurringRule,
  type RetryRecurring,
} from "../shared/recurring.js";
import { requireActiveBook, validateLedgerAccount } from "./accounts.js";
import { saveRecord } from "./records.js";
import type { BookState, LedgerStore, StoredBookState } from "./store.js";

type Authorization = CapabilityContext;
type Slot = { periodId: string; date: string; scheduledAt: string };
const actionId = DOMAIN_AUTOMATION_ACTIONS.recurring;
const target = (bookId: string, ruleId: string): AutomationObjectRef => ({
  kind: "ledger-recurring",
  id: JSON.stringify([bookId, ruleId]),
});
const businessWindow = { kind: "bounded-window" as const, windowMinutes: 45 * 24 * 60, limit: 31 };
const calendarField = { required: true, nullable: false, fixedReason: "请在账本固定收支条目中修改日历" };
const action: ActionDefinition = {
  actionId,
  version: "1",
  title: "生成固定收支",
  description: "按账本业务日期生成已启用的固定收支",
  triggers: ["calendar"],
  fields: [
    {
      ...calendarField,
      path: "trigger.frequency",
      label: "周期",
      kind: "enum",
      choices: [
        { value: "daily", label: "每日" },
        { value: "weekly", label: "每周" },
        { value: "monthly", label: "每月" },
      ],
    },
    { ...calendarField, path: "trigger.startOn", label: "起始业务日", kind: "date" },
    { ...calendarField, path: "trigger.time", label: "本地时间", kind: "time" },
    {
      ...calendarField,
      required: false,
      path: "trigger.dayOfMonth",
      label: "月内日期",
      kind: "number",
      min: 1,
      max: 31,
      step: 1,
    },
    { ...calendarField, required: false, path: "trigger.weekdays", label: "星期", kind: "weekdays" },
  ],
  selectors: [{ selectorId: "rule", kind: "ledger-recurring", label: "固定收支条目" }],
  targetSelectorId: "rule",
  missed: { allowed: [businessWindow], default: businessWindow },
  operations: ["update", "pause", "resume", "delete"],
  externalUse: "write",
  overlap: "skip",
  redeliver: "idempotent",
};

function schedule(rule: Pick<RecurringRule, "startOn" | "frequency">): Extract<PlanSchedule, { kind: "calendar" }> {
  const { startOn, frequency } = rule;
  const start = new Date(startOn + "T00:00:00Z");
  return {
    kind: "calendar",
    frequency,
    startOn,
    time: "00:00",
    ...(frequency === "weekly" && { weekdays: [start.getUTCDay()] }),
    ...(frequency === "monthly" && { dayOfMonth: start.getUTCDate() }),
  };
}

function applyPeriod(
  state: BookState,
  rule: RecurringRule,
  slot: Slot,
  occurrenceId: string,
  previous?: RecurringPeriod,
) {
  const { type, currency, accountId, amountMinor, memo, title } = rule;
  const base = { ...slot, occurrenceId, ruleId: rule.id, attempts: (previous?.attempts ?? 0) + 1 };
  let period: RecurringPeriod;
  try {
    const row = saveRecord(
      state,
      {
        type,
        currency,
        accountId,
        amountMinor,
        memo,
        occurredAt: slot.scheduledAt,
        payee: null,
        categoryId: null,
        tagIds: [],
        attachmentIds: [],
      },
      title,
    );
    period = { ...base, state: "generated", recordId: row.id, error: null };
    state.recordReferences.push({ kind: "occurrence", targetId: slot.periodId, recordId: row.id });
  } catch (failure) {
    if (!isHuhuError(failure) || !["INVALID_INPUT", "NOT_FOUND"].includes(failure.code)) throw failure;
    period = { ...base, state: "failed", recordId: null, error: failure.message };
  }
  if (previous) state.recurringPeriods[state.recurringPeriods.indexOf(previous)] = period;
  else state.recurringPeriods.push(period);
  return period;
}

export class LedgerRecurring {
  private host?: AutomationPlanHost;

  constructor(
    private readonly store: LedgerStore,
    api: HuhuApi,
    private readonly lifetime: AbortSignal,
  ) {
    api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, (host) => {
      host.registerAction(action, {
        verifyObject: (_, reference) => {
          try {
            this.binding(reference);
            return "allowed";
          } catch (error) {
            if (isHuhuError(error) && error.code === "NOT_FOUND") return "not-owned";
            throw error;
          }
        },
        validatePlan: ({ target: reference, trigger, operation }) => {
          const { rule } = this.binding(reference);
          const initial = operation === "preview" || operation === "create";
          const calendar = schedule(!initial && trigger.kind === "calendar" ? trigger : rule);
          return canonicalJson(trigger) === canonicalJson(calendar)
            ? []
            : [{ path: "trigger", reason: "fixed", message: "请在账本固定收支条目中修改日历" }];
        },
        availability: ({ target: reference }) => {
          try {
            return this.binding(reference).state.book.status === "active"
              ? { state: "ready" }
              : { state: "blocked", reason: "target-unavailable" };
          } catch {
            return { state: "blocked", reason: "target-unavailable" };
          }
        },
        async preflight() {
          return { kind: "ready", safeSummary: "按本地账本业务日期生成固定收支" };
        },
        execute: async ({ target: reference }, context) => {
          const { state, rule } = this.binding(reference);
          const { occurrence } = context;
          if (occurrence.timing.trigger !== "scheduled") throw errors.invalidInput("固定收支须按业务日运行");
          const scheduledAt = occurrence.timing.scheduledFor;
          const date = ledgerBusinessDate(scheduledAt, occurrence.effectiveZone);
          const periodId = `${rule.id}:${date}`;
          const prior = state.recurringPeriods.find((period) => period.periodId === periodId);
          if (prior) return this.effect(occurrence.operationRef, prior);
          const period = await this.store.change(
            { signal: context.signal, assertCapabilityCurrent: context.assertAdmissible },
            state.book.id,
            state.book.revision,
            (draft) => {
              requireActiveBook(draft);
              return (
                draft.recurringPeriods.find((row) => row.periodId === periodId) ??
                applyPeriod(draft, this.find(draft, rule.id), { periodId, date, scheduledAt }, occurrence.occurrenceId)
              );
            },
          );
          return this.effect(occurrence.operationRef, period);
        },
        inspect: async (ref) => {
          const id = ref.replace(/^occ-/, "");
          for (const book of this.store.list().books) {
            const period = this.store
              .snapshot(book.id)
              .recurringPeriods.find(({ occurrenceId }) => occurrenceId === id);
            if (period) return { kind: "accepted", effect: this.effect(ref, period) };
          }
          return { kind: "confirmed-not-accepted", reason: "未保存该业务日期的收支流水" };
        },
      });
      this.host = host;
      return () => {
        if (this.host === host) delete this.host;
      };
    });
  }

  private effect(operationRef: string, period: RecurringPeriod) {
    return {
      operationRef,
      state: period.state === "generated" ? ("completed" as const) : ("failed" as const),
      domainRef: { kind: period.recordId ? "ledger-record" : "ledger-period", id: period.recordId ?? period.periodId },
      safeSummary: period.state === "generated" ? "已生成本期固定收支" : "固定收支未通过账本校验",
    };
  }

  private find(state: BookState, ruleId: string) {
    const rule = state.recurring.find(({ id }) => id === ruleId);
    if (!rule) throw errors.notFound("固定收支规则不存在");
    return rule;
  }

  private binding(reference: AutomationObjectRef) {
    let bookId: unknown, ruleId: unknown;
    try {
      [bookId, ruleId] = JSON.parse(reference.id);
    } catch {
      throw errors.notFound("固定收支来源不存在");
    }
    if (typeof bookId !== "string" || typeof ruleId !== "string" || reference.id !== target(bookId, ruleId).id)
      throw errors.notFound("固定收支来源不存在");
    const state = this.store.snapshot(bookId);
    return { state, rule: this.find(state, ruleId) };
  }

  private plan(bookId: string, ruleId: string) {
    return this.host?.userPlan(actionId, target(bookId, ruleId))?.detail ?? null;
  }

  async create(c: Authorization, { bookId, expectedRevision, rule: input }: z.output<typeof OpenRecurring>) {
    this.lifetime.throwIfAborted();
    const host = this.host;
    if (!host) throw errors.pluginDisabled("automations");
    const signal = AbortSignal.any([this.lifetime, c.signal]);
    const rule = { ...input, planId: recurringPlanId(bookId, input.id) };
    const state = this.store.snapshot(bookId);
    const prior = state.recurring.find(({ id }) => id === input.id);
    if (prior) {
      if (canonicalJson(prior) !== canonicalJson(rule)) throw errors.idempotencyMismatch();
    } else {
      await this.store.change({ ...c, signal }, bookId, expectedRevision, (draft) => {
        requireActiveBook(draft);
        validateLedgerAccount(draft, rule.accountId, rule.currency);
        draft.recurring.push(rule);
      });
    }
    if (!this.plan(bookId, rule.id)) {
      const result = await host.createUser(
        {
          actionId,
          target: target(bookId, rule.id),
          trigger: schedule(rule),
          intent: "paused",
          params: {},
          intentId: automationIntentId(rule.planId),
        },
        { ...c, signal },
      );
      if (result.outcome !== "completed") throw errors.invalidInput("无法创建固定收支计划", result);
    }
    return this.row(this.store.snapshot(bookId), rule);
  }

  private row(state: StoredBookState, rule: RecurringRule): RecurringRow {
    const owned = this.host?.userPlan(actionId, target(state.book.id, rule.id));
    const trigger = owned?.configuration?.trigger;
    return {
      rule: {
        ...rule,
        ...(owned && { planId: owned.detail.planId }),
        ...(trigger?.kind === "calendar" && { startOn: trigger.startOn, frequency: trigger.frequency }),
      },
      plan: owned?.detail ?? null,
      periods: state.recurringPeriods
        .filter(({ ruleId }) => ruleId === rule.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    };
  }

  list(state: BookState): RecurringList {
    return { revision: state.book.revision, rows: state.recurring.map((rule) => this.row(state, rule)) };
  }

  backupRules(state: StoredBookState): RecurringRule[] {
    return state.recurring.map((rule) => ({ ...this.row(state, rule).rule, planId: rule.planId }));
  }

  async editCalendar(c: Authorization, input: z.output<typeof EditRecurringCalendar>): Promise<RecurringRow> {
    const state = this.store.snapshot(input.bookId);
    requireActiveBook(state);
    const rule = this.find(state, input.ruleId);
    const host = this.host;
    if (!host) throw errors.pluginDisabled("automations");
    const object = target(input.bookId, rule.id);
    const prior = host.userPlan(actionId, object);
    if (!prior) throw errors.notFound("固定收支计划");
    const next = schedule(input);
    const result = await host.updateUser(
      {
        planId: prior.detail.planId,
        expectedRevision: input.expectedPlanRevision,
        intentId: input.intentId,
        patch: {
          "trigger.frequency": next.frequency,
          "trigger.startOn": next.startOn,
          ...(next.weekdays && { "trigger.weekdays": next.weekdays }),
          ...(next.dayOfMonth && { "trigger.dayOfMonth": next.dayOfMonth }),
        },
      },
      c,
      {
        expectedTarget: object,
        confirmedFields: ["trigger.frequency", "trigger.startOn", "trigger.weekdays", "trigger.dayOfMonth"],
      },
    );
    if (result.outcome === "not-accepted" && result.error.kind === "revision-conflict")
      throw errors.versionConflict(result.error.currentRevision);
    if (result.outcome !== "completed") throw errors.invalidInput("无法更新日历，请核对计划状态与待结算期次", result);
    return this.row(this.store.snapshot(input.bookId), rule);
  }

  ensure(c: Authorization, bookId: string, ruleId: string) {
    const state = this.store.snapshot(bookId);
    requireActiveBook(state);
    const { planId: _planId, ...rule } = this.find(state, ruleId);
    return this.create(c, { bookId, expectedRevision: state.book.revision, rule });
  }

  preview(bookId: string, ruleId: string): RecurringPreview {
    const state = this.store.snapshot(bookId);
    this.find(state, ruleId);
    const nextAt = this.plan(bookId, ruleId)?.nextAt;
    return { nextDate: nextAt ? ledgerBusinessDate(nextAt, state.zone) : null, pending: [], truncated: false };
  }

  retry(c: Authorization, { bookId, ruleId, periodId, expectedRevision }: z.output<typeof RetryRecurring>) {
    const state = this.store.snapshot(bookId);
    const rule = this.find(state, ruleId);
    const known = state.recurringPeriods.find((row) => row.periodId === periodId && row.ruleId === ruleId);
    if (!known) throw errors.notFound("没有该固定收支期次");
    if (known.state === "generated") return known;
    const host = this.host;
    if (!host) throw errors.pluginDisabled("automations");
    const plan = this.plan(bookId, rule.id);
    const check = () => {
      c.assertCapabilityCurrent?.();
      if (this.host !== host) throw errors.pluginDisabled("automations");
      const current = this.plan(bookId, rule.id);
      if (
        !current ||
        current.revision !== plan?.revision ||
        current.intent !== "enabled" ||
        current.availability.state !== "ready"
      ) {
        throw errors.permissionDenied("原计划需要在本机启用后才能重试");
      }
    };
    return this.store.change(
      {
        signal: AbortSignal.any([this.lifetime, c.signal]),
        assertCapabilityCurrent: check,
      },
      bookId,
      expectedRevision,
      (draft) => {
        requireActiveBook(draft);
        const prior = draft.recurringPeriods.find((row) => row.periodId === periodId && row.ruleId === ruleId)!;
        return applyPeriod(
          draft,
          rule,
          { periodId, date: prior.date, scheduledAt: prior.scheduledAt },
          prior.occurrenceId,
          prior,
        );
      },
    );
  }
}
