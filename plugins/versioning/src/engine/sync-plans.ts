import {
  AUTOMATIONS_HOST_SERVICE,
  DOMAIN_AUTOMATION_ACTIONS,
  errors,
  type ActionDefinition,
  type AutomationPlanHost,
  type BuiltinPlanDefinition,
  type OwnedAutomationPlan,
} from "@huhu/contracts";
import { AutomationCheckpoints, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import { MAX_INTERVAL_SEC, MIN_INTERVAL_SEC, type AutoSync, type AutoSyncConfig, type RunMode } from "./auto-sync.js";

const modes = ["pull", "sync"] as const;
const definitions = { pull: "versioning.sync-pull", sync: "versioning.sync-push" };
const defaults = { pull: 30, sync: 60 };
const object = (mode: RunMode) => ({ kind: "git-sync", id: mode === "pull" ? "pull" : "push" });
const action: ActionDefinition = {
  actionId: DOMAIN_AUTOMATION_ACTIONS.git,
  version: "1",
  title: "同步 Git 仓库",
  description: "拉取或完整同步当前资料库的 Git 仓库",
  triggers: ["interval"],
  selectors: [{ selectorId: "mode", kind: "git-sync", label: "固定仓库和同步方式" }],
  targetSelectorId: "mode",
  fields: [
    {
      path: "trigger.every",
      kind: "number",
      label: "运行间隔",
      required: true,
      nullable: false,
      min: MIN_INTERVAL_SEC,
      max: MAX_INTERVAL_SEC,
      step: 1,
    },
  ],
  missed: {
    allowed: [{ kind: "latest-within-grace", graceMinutes: 30 }],
    default: { kind: "latest-within-grace", graceMinutes: 30 },
  },
  externalUse: "none",
  overlap: "coalesce",
  redeliver: "never",
  operations: ["update", "pause", "resume", "runNow", "delete"],
  runWhenPaused: true,
};

function definition(mode: RunMode): BuiltinPlanDefinition {
  return {
    definitionId: definitions[mode],
    actionId: action.actionId,
    instanceScope: "vault",
    initialIntent: "paused",
    version: "1",
    defaults: { trigger: { kind: "interval", unit: "seconds", every: defaults[mode] }, params: {} },
    fixed: { "trigger.unit": { reason: "按秒计算 Git 间隔", value: "seconds" } },
    overridable: ["trigger.every"],
    operations: ["update", "pause", "resume", "runNow", "restoreDefaults"],
  };
}

function seconds(plan: OwnedAutomationPlan | null, fallback: number): number {
  const trigger = plan?.configuration?.trigger;
  return trigger?.kind === "interval"
    ? trigger.every * { seconds: 1, minutes: 60, hours: 3600 }[trigger.unit]
    : fallback;
}

export type GitPlanRevisions = Record<RunMode, string | null>;

export class GitSyncPlans {
  private host?: AutomationPlanHost;

  constructor(private readonly api: HuhuApi) {}

  register(auto: AutoSync, hasRemote: () => boolean, head: () => Promise<string | null>) {
    const receipts = new AutomationCheckpoints(this.api.vault, "versioning");
    this.api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, async (host, binding) => {
      const syncMode = (id: string) => (id === "pull" ? ("pull" as const) : ("sync" as const));
      host.registerAction(action, {
        verifyObject: (_, target) => (target.id === "pull" || target.id === "push" ? "allowed" : "not-owned"),
        availability: ({ target }) => {
          if (!hasRemote()) return { state: "blocked", reason: "target-unavailable" };
          const status = auto.availability(syncMode(target.id));
          return status.state === "ready"
            ? status
            : {
                state: "blocked",
                reason: status.reason === "credentials-unavailable" ? "credentials-unavailable" : "domain-conflict",
              };
        },
        async preflight() {
          return { kind: "ready", safeSummary: "当前 Git 仓库和固定同步方式" };
        },
        async execute({ target }, context) {
          const ref = context.occurrence.operationRef;
          return receipts.run(context, async () => {
            const isCurrent = () => {
              try {
                context.assertAdmissible();
                return true;
              } catch {
                return false;
              }
            };
            const result = await auto.run(syncMode(target.id), {
              signal: context.signal,
              isCurrent,
              manual: context.occurrence.timing.trigger === "manual",
            });
            if (result === "skipped")
              return {
                state: "completed",
                outcome: "skipped",
                reason: "git-unavailable",
                operationRef: ref,
                domainRef: null,
                safeSummary: "Git 同步条件已变化",
              };
            const commit = await head();
            return {
              state: "completed",
              operationRef: ref,
              domainRef: commit ? { kind: "git-commit", id: commit } : null,
              safeSummary: "Git 同步完成",
            };
          });
        },
        async inspect(ref) {
          return receipts.inspect(ref);
        },
      });
      for (const mode of modes) host.registerBuiltin(definition(mode));
      if (!this.api.vault.files.readOnly)
        await host.ensureBuiltins(modes.map((mode) => ({ definitionId: definitions[mode], object: object(mode) })));
      binding.assertActive();
      this.host = host;
      return () => {
        if (this.host === host) delete this.host;
      };
    });
  }

  available(): boolean {
    return !!this.host;
  }

  private read(mode: RunMode) {
    return this.host?.builtin(definitions[mode], object(mode)) ?? null;
  }

  plans() {
    return { pull: this.read("pull")?.detail ?? null, sync: this.read("sync")?.detail ?? null };
  }

  config(): AutoSyncConfig {
    const pull = this.read("pull");
    const sync = this.read("sync");
    return {
      mode: sync?.detail.intent === "enabled" ? "full" : pull?.detail.intent === "enabled" ? "follow" : "off",
      pullIntervalSec: seconds(pull, defaults.pull),
      pushIntervalSec: seconds(sync, defaults.sync),
    };
  }

  revisions(): GitPlanRevisions {
    const { pull, sync } = this.plans();
    return { pull: pull?.revision ?? null, sync: sync?.revision ?? null };
  }

  wake(mode: RunMode): void {
    const plan = this.read(mode);
    if (plan?.detail.intent === "enabled") this.host?.wake(plan.detail);
  }

  async configure(
    config: AutoSyncConfig,
    touched: { pull: boolean; sync: boolean; mode: boolean },
    expected: GitPlanRevisions,
    caller: CapabilityContext,
  ): Promise<void> {
    const host = this.host;
    if (!host) throw errors.pluginDisabled("automations");
    const updates = modes.flatMap((mode) => {
      if (!touched.mode && !touched[mode]) return [];
      const plan = this.read(mode);
      if (!plan || plan.detail.revision !== expected[mode]) throw errors.versionConflict(plan?.detail.revision ?? "");
      const { planId, revision } = plan.detail;
      const enabled = config.mode === "full" || (config.mode === "follow" && mode === "pull");
      return [
        {
          planId,
          revision,
          ...(touched.mode && { intent: enabled ? ("enabled" as const) : ("paused" as const) }),
          ...(touched[mode] && { every: mode === "pull" ? config.pullIntervalSec : config.pushIntervalSec }),
        },
      ];
    });
    if (updates.length) host.configureBuiltins(updates, caller);
  }
}
