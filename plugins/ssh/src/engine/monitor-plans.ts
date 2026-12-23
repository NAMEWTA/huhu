import {
  AUTOMATIONS_HOST_SERVICE,
  DOMAIN_AUTOMATION_ACTIONS,
  errors,
  type ActionDefinition,
  type AutomationPlanHost,
  type BuiltinPlanDefinition,
  type ScopedAutomationHandlers,
} from "@huhu/contracts";
import type { HuhuApi } from "@huhu/kernel";
import { PANEL_INTERVALS, PanelInterval, type MonitorPanel } from "../shared/monitoring.js";
import type { MonitorPanels } from "./monitor-panels.js";
import type { Monitors } from "./monitors.js";

const definitionId = "ssh.monitor-sample";
const actionId = DOMAIN_AUTOMATION_ACTIONS.monitor;
const targetFor = (id: string) => ({ kind: "ssh-monitor-panel", id });
const action: ActionDefinition = {
  actionId,
  version: "1",
  title: "采样 SSH 监控面板",
  description: "使用现有获准 SSH 连接采样保存的监控面板",
  triggers: ["interval"],
  fields: [],
  selectors: [{ selectorId: "panel", kind: "ssh-monitor-panel", label: "监控面板" }],
  targetSelectorId: "panel",
  missed: { allowed: [{ kind: "skip" }], default: { kind: "skip" } },
  overlap: "skip",
  redeliver: "never",
  externalUse: "none",
  userCreation: false,
  operations: ["update", "pause", "resume"],
};
const definition: BuiltinPlanDefinition = {
  definitionId,
  actionId,
  instanceScope: "object",
  version: "1",
  initialIntent: "paused",
  defaults: { trigger: { kind: "interval", unit: "seconds", every: 5 }, params: {} },
  fixed: { "trigger.unit": { value: "seconds", reason: "采样间隔按秒计算" } },
  overridable: ["trigger.every"],
  overrideChoices: { "trigger.every": PANEL_INTERVALS.map((value) => ({ value, label: `${value} 秒` })) },
  operations: ["update", "pause", "resume", "restoreDefaults"],
};

export class MonitorPlans {
  private host?: AutomationPlanHost;

  constructor(
    private readonly api: HuhuApi,
    private readonly panels: MonitorPanels,
  ) {}

  register(monitors: Monitors) {
    this.api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, async (host, binding) => {
      host.registerAction(action, {
        verifyObject: (_, target) => (this.panels.get(target.id) ? "allowed" : "not-owned"),
        availability: ({ target }) => {
          const status = monitors.availability(target.id);
          return status.state === "ready"
            ? status
            : {
                state: "blocked",
                reason: status.reason === "target-unavailable" ? "target-unavailable" : "connection-unavailable",
              };
        },
        preflight: async ({ target }) => ({ kind: "ready", safeSummary: this.panels.get(target.id)!.name }),
        execute: async ({ target }, context: Parameters<ScopedAutomationHandlers["execute"]>[1]) => {
          context.assertAdmissible();
          const outcome = await monitors.sampleDashboard(target.id, context);
          return {
            state: outcome === "skipped" ? "completed" : outcome,
            ...(outcome === "skipped" && { outcome: "no-change" as const }),
            operationRef: context.occurrence.operationRef,
            domainRef: { kind: "ssh-monitor-panel", id: target.id },
            safeSummary: {
              skipped: "此槽没有新采样",
              completed: "已采样原 SSH 面板",
              partial: "部分主机采样失败",
              failed: "主机采样失败",
            }[outcome],
          };
        },
      });
      host.registerBuiltin(definition);
      this.host = host;
      binding.onDispose(() => {
        if (this.host === host) delete this.host;
      });
      if (!this.api.vault.files.readOnly) {
        const panels = this.panels.list();
        for (const panel of panels) await this.ensure(panel, binding.signal);
        for (const {
          detail: { target },
        } of host.builtins(definitionId))
          if (!panels.some(({ id }) => id === target.id)) host.retireBuiltin(definitionId, target);
      }
    });
  }

  private async ensure(panel: MonitorPanel, signal: AbortSignal) {
    const host = this.host;
    if (!host) throw errors.pluginDisabled("automations");
    const target = targetFor(panel.id);
    const prior = host.builtin(definitionId, target);
    if (prior) return prior;
    const saved = await host.ensureBuiltin(definitionId, target);
    if (panel.interval !== 5) host.configureBuiltins([{ ...saved, every: panel.interval }], { signal });
    return host.builtin(definitionId, target)!;
  }

  inspect(id: string) {
    const stored = this.host?.builtin(definitionId, targetFor(id));
    if (!stored || stored.configuration?.trigger.kind !== "interval") return null;
    return { ...stored.detail, everySeconds: stored.configuration.trigger.every };
  }

  read(id: string) {
    return this.host?.builtin(definitionId, targetFor(id))?.detail ?? null;
  }

  project(panel: MonitorPanel): MonitorPanel {
    const plan = this.read(panel.id);
    const interval = PanelInterval.safeParse(this.inspect(panel.id)?.everySeconds);
    return plan ? { ...panel, interval: interval.success ? interval.data : panel.interval, plan } : panel;
  }

  check(id: string, expectedRevision: string | null | undefined): void {
    const current = this.read(id);
    if (expectedRevision !== undefined && expectedRevision !== (current?.revision ?? null))
      throw errors.versionConflict(current?.revision ?? "");
  }

  async set(
    panel: MonitorPanel,
    intent: "paused" | "enabled" | "deleted",
    signal: AbortSignal,
    expectedRevision?: string | null,
    interval?: MonitorPanel["interval"],
  ) {
    this.api.vault.files.assertWritable();
    const host = this.host;
    if (!host) throw errors.pluginDisabled("automations");
    this.check(panel.id, expectedRevision);
    if (intent === "deleted") {
      host.retireBuiltin(definitionId, targetFor(panel.id));
      return;
    }
    const {
      detail: { planId, revision },
    } = await this.ensure(panel, signal);
    host.configureBuiltins([{ planId, revision, intent, ...(interval !== undefined && { every: interval }) }], {
      signal,
    });
  }

  wake(id: string): void {
    const current = this.read(id);
    if (current?.intent === "enabled") this.host?.wake(current);
  }
}
