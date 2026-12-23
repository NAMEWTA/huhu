import {
  AUTOMATIONS_HOST_SERVICE,
  PlanDetailSchema,
  type ActionDefinition,
  type AutomationObjectRef,
  type AutomationPlanHost,
  type BuiltinPlanDefinition,
  type ScopedAutomationHandlers,
  type VerifyAutomationObject,
} from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import type { MailAccount, openMailAccounts } from "./accounts.js";
import { MailAccountError } from "./discovery.js";
import { uuid } from "./draft-content.js";
import type { MailNotificationSink, registerMessageCache } from "./message-cache.js";
import { mailTool, requireMailCaller } from "./tool-access.js";

const accountKind = "mail-account";
const definitionId = "mail.account-sync";
const phase = z.enum(["idle", "refreshing", "ready", "retrying"]);
const syncAccount = z.strictObject({
  accountId: uuid,
  plan: PlanDetailSchema,
  minutes: z.int().min(1).max(1440),
  phase,
  at: z.iso.datetime().nullable(),
});
type SyncState = { phase: z.infer<typeof phase>; at: string };

export interface MailSyncOptions {
  notify?: MailNotificationSink;
  now?: () => number;
}

const catchUp = { kind: "latest-within-grace", graceMinutes: 15 } as const;
const syncAction: ActionDefinition = {
  actionId: "mail.sync.refresh",
  version: "1",
  title: "同步邮箱账户",
  description: "刷新该账户已选的邮件目录。",
  triggers: ["interval"],
  fields: [
    {
      path: "trigger.every",
      kind: "number",
      label: "刷新间隔（分钟）",
      min: 1,
      max: 1440,
      step: 1,
      required: true,
      nullable: false,
    },
  ],
  selectors: [{ selectorId: accountKind, kind: accountKind, label: "邮箱账户" }],
  targetSelectorId: accountKind,
  missed: { allowed: [catchUp], default: catchUp },
  overlap: "coalesce",
  redeliver: "never",
  externalUse: "none",
  workbenchUse: "desktop-and-web",
  userCreation: false,
  runWhenPaused: true,
};

const syncDefinition: BuiltinPlanDefinition = {
  definitionId,
  version: "1",
  actionId: syncAction.actionId,
  instanceScope: "object",
  defaults: { trigger: { kind: "interval", every: 15, unit: "minutes" }, params: {} },
  fixed: { "trigger.unit": { value: "minutes", reason: "同步间隔以分钟为单位" } },
  overridable: ["trigger.every"],
  operations: ["update", "pause", "resume", "runNow", "restoreDefaults"],
};

export const syncSettingsDescriptor = defineCapabilityDescriptor({
  ...mailTool,
  name: "mail.sync.settings",
  title: "查看邮箱账户同步计划",
  description: "读取各邮箱账户的同步周期、计划和最近刷新状态。",
  risk: "normal",
  scope: "read",
  input: z.strictObject({}),
  output: z.strictObject({ available: z.boolean(), accounts: z.array(syncAccount) }),
});

export function registerMailSyncSchedule(
  api: HuhuApi,
  accounts: ReturnType<typeof openMailAccounts> | undefined,
  messages: Pick<ReturnType<typeof registerMessageCache>, "refresh" | "signal">,
  stopped: AbortSignal,
  now: () => number,
) {
  let planHost: AutomationPlanHost | undefined;
  let reconciliation: Promise<void> = Promise.resolve();
  const states = new Map<string, SyncState>();
  const watchers = new Map<string, AbortController>();
  const waiting = new Set<Promise<unknown>>();
  const active = new Set<Promise<unknown>>();
  const changed = () => {
    if (!stopped.aborted) api.events.publish("entity.changed", { kind: "mail-sync", id: "schedule", op: "updated" });
  };
  const accountObject = (id: string): AutomationObjectRef => ({ kind: accountKind, id });
  const setPhase = (accountId: string, phase: SyncState["phase"]) => {
    if (stopped.aborted) return;
    states.set(accountId, { phase, at: new Date(now()).toISOString() });
    changed();
  };
  const stopWatcher = (id: string) => {
    watchers.get(id)?.abort();
    watchers.delete(id);
  };

  function watchInbox(
    account: MailAccount,
    cursor: NonNullable<Awaited<ReturnType<typeof messages.refresh>>["idle"]>,
    binding: AbortSignal,
  ) {
    if (!accounts || watchers.size >= 2 || binding.aborted) return;
    const { accountId, revision } = account;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      binding,
      stopped,
      controller.signal,
      accounts.signal(accountId),
      messages.signal(),
    ]);
    watchers.set(accountId, controller);
    const task = accounts
      .waitForInbox(
        accountId,
        cursor.folder,
        cursor,
        () => {
          if (signal.aborted) return;
          stopWatcher(accountId);
          if (accounts.visibleDefinition(accountId)?.revision !== revision) return;
          const plan = planHost?.builtin(definitionId, accountObject(accountId));
          if (plan) planHost?.wake(plan.detail);
        },
        signal,
      )
      .catch(() => undefined)
      .finally(() => {
        if (watchers.get(accountId) === controller) watchers.delete(accountId);
        waiting.delete(task);
      });
    waiting.add(task);
  }

  const verifyObject: VerifyAutomationObject = (selector, target) =>
    selector.kind === accountKind && target.kind === accountKind && !!accounts?.visibleDefinition(target.id)
      ? "allowed"
      : "invalid";

  async function refreshAccount(
    target: AutomationObjectRef,
    context: Parameters<ScopedAutomationHandlers["execute"]>[1],
    binding: AbortSignal,
  ) {
    const accountId = target.id;
    const { occurrence, assertAdmissible } = context;
    const signal = AbortSignal.any([context.signal, stopped, messages.signal()]);
    const receipt = { operationRef: occurrence.operationRef, domainRef: target };
    const skipped = (reason: string, safeSummary: string) => ({
      ...receipt,
      state: "completed" as const,
      outcome: "skipped" as const,
      reason,
      safeSummary,
    });
    const account = (await accounts?.list())?.find((row) => row.accountId === accountId);
    if (!accounts || !account) return skipped("account-unavailable", "邮箱账户已不可用");
    if (account.authState["account-password"] !== "configured")
      return skipped("credentials-unavailable", "邮箱凭据不可用");

    let succeeded = 0;
    let failed = 0;
    let updated = 0;
    let revision = account.revision;
    stopWatcher(accountId);
    setPhase(accountId, "refreshing");
    try {
      assertAdmissible();
      if (account.definition.oauth) await accounts.ensureOAuthAccess(accountId, signal);
      const current = accounts.visibleDefinition(accountId);
      if (!current || (!account.definition.oauth && current.revision !== revision))
        return skipped("account-changed", "邮箱账户配置已变化");
      revision = current.revision;
      let idle: Awaited<ReturnType<typeof messages.refresh>>["idle"];
      for (const folder of current.definition.folders) {
        signal.throwIfAborted();
        assertAdmissible();
        if (accounts.visibleDefinition(accountId)?.revision !== revision)
          return skipped("account-changed", "邮箱账户配置已变化");
        try {
          let more: boolean;
          let folderUpdated = false;
          do {
            assertAdmissible();
            const result = await messages.refresh({ accountId, folder: folder.path }, signal);
            more = result.more;
            folderUpdated ||= result.mailboxChanged || result.contentChanged;
            idle ??= result.idle;
          } while (more);
          succeeded++;
          if (folderUpdated) updated++;
        } catch (error) {
          signal.throwIfAborted();
          assertAdmissible();
          if (error instanceof MailAccountError && error.code === "oauth-reauthorize") throw error;
          failed++;
        }
      }
      if (accounts.visibleDefinition(accountId)?.revision !== revision)
        return skipped("account-changed", "邮箱账户配置已变化");
      if (idle && !failed) watchInbox({ ...account, revision }, idle, binding);
      const safeSummary = `已刷新 ${succeeded} 个目录，${updated} 个有更新，${failed} 个失败`;
      if (failed) return { ...receipt, state: succeeded ? ("partial" as const) : ("failed" as const), safeSummary };
      return {
        ...receipt,
        state: "completed" as const,
        safeSummary,
        ...(!updated && { outcome: "no-change" as const }),
      };
    } catch (error) {
      signal.throwIfAborted();
      assertAdmissible();
      if (error instanceof MailAccountError && error.code === "oauth-reauthorize") {
        api.events.publish("entity.changed", { kind: "mail-account", id: accountId, op: "updated" });
        return skipped("credentials-unavailable", "请重新授权邮箱账户");
      }
      return { ...receipt, state: "failed" as const, safeSummary: "无法刷新邮箱账户" };
    } finally {
      if (signal.aborted || accounts.visibleDefinition(accountId)?.revision !== revision) {
        states.delete(accountId);
        changed();
      } else {
        setPhase(accountId, failed || !succeeded ? "retrying" : "ready");
      }
    }
  }

  function reconcile(host: AutomationPlanHost, signal: AbortSignal) {
    const next = reconciliation
      .catch(() => undefined)
      .then(async () => {
        if (signal.aborted || stopped.aborted || api.vault.files.readOnly || !accounts) return;
        const rows = await accounts.list();
        if (signal.aborted || stopped.aborted) return;
        const ids = new Set(rows.map(({ accountId }) => accountId));
        for (const { detail } of host.builtins(definitionId)) {
          if (ids.has(detail.target.id) || accounts.visibleDefinition(detail.target.id)) continue;
          host.retireBuiltin(definitionId, detail.target);
          states.delete(detail.target.id);
          stopWatcher(detail.target.id);
        }
        for (const { accountId } of rows) {
          if (signal.aborted || stopped.aborted) return;
          if (accounts.visibleDefinition(accountId)) await host.ensureBuiltin(definitionId, accountObject(accountId));
        }
        changed();
      });
    reconciliation = next;
    return next;
  }

  let sourceSignal: AbortSignal | undefined;
  api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, async (host, binding) => {
    host.registerAction(syncAction, {
      verifyObject,
      async preflight({ target }, { signal }) {
        const account = (await accounts?.list())?.find((row) => row.accountId === target.id);
        signal.throwIfAborted();
        if (!account) return { kind: "skipped", reason: "account-unavailable" };
        if (account.authState["account-password"] !== "configured")
          return { kind: "skipped", reason: "credentials-unavailable" };
        return { kind: "ready", safeSummary: `刷新 ${account.definition.folders.length} 个已选目录` };
      },
      execute({ target }, context) {
        const work = refreshAccount(target, context, binding.signal);
        active.add(work);
        return work.finally(() => active.delete(work));
      },
    });
    host.registerBuiltin(syncDefinition);
    planHost = host;
    sourceSignal = binding.signal;
    binding.signal.addEventListener(
      "abort",
      () => {
        if (planHost !== host) return;
        planHost = undefined;
        sourceSignal = undefined;
        for (const id of watchers.keys()) stopWatcher(id);
        states.clear();
        changed();
      },
      { once: true },
    );
    await reconcile(host, binding.signal);
  });

  api.defineCapability(
    bindCapability(syncSettingsDescriptor, async ({ caller }) => {
      requireMailCaller(caller, syncSettingsDescriptor.name);
      await reconciliation;
      const host = planHost;
      if (!host || !accounts) return { available: false, accounts: [] };
      const rows = host.builtins(definitionId).flatMap(({ detail, configuration }) => {
        const accountId = detail.target.id;
        if (configuration?.trigger.kind !== "interval" || !accounts.visibleDefinition(accountId)) return [];
        return [
          {
            accountId,
            plan: detail,
            minutes: configuration.trigger.every,
            ...(states.get(accountId) ?? { phase: "idle" as const, at: null }),
          },
        ];
      });
      return { available: true, accounts: rows };
    }),
  );

  const off = api.events.subscribe((event) => {
    if (event.type !== "entity.changed" || !("kind" in event.payload)) return;
    if (event.payload.kind === accountKind) {
      if (event.payload.id) stopWatcher(event.payload.id);
      if (planHost && sourceSignal) void reconcile(planHost, sourceSignal).catch(() => undefined);
    }
    if (event.payload.kind === "mail-cache") {
      for (const id of watchers.keys()) stopWatcher(id);
      states.clear();
      changed();
    }
  });
  return async () => {
    off();
    for (const id of watchers.keys()) stopWatcher(id);
    await Promise.allSettled([reconciliation, ...active, ...waiting]);
  };
}
