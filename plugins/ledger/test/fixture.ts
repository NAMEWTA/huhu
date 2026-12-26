import { randomUUID } from "node:crypto";
import path from "node:path";
import { mkdirSync, renameSync } from "node:fs";
import { DOMAIN_AUTOMATION_ACTIONS, PluginManifestSchema } from "@huhu/contracts";
import {
  CapabilityRegistry,
  createHuhuContext,
  Dispatcher,
  EventBus,
  GatewayAudit,
  IdempotencyStore,
  PluginManager,
} from "@huhu/kernel";
import { OperationLog, SemanticRepository, SystemDeletion, Vault, VaultFiles, VaultIndex } from "@huhu/vault";
import { applyPlanRuntime } from "../../automations/src/engine/plan-runtime.js";
import { planManagementDescriptors } from "../../automations/src/engine/plan-management.js";
import { ScheduleGate } from "../../automations/src/engine/schedule-gate.js";
import type { PlanScheduler } from "../../automations/src/engine/plan-scheduler.js";
import automationsManifest from "../../automations/huhu-plugin.json";
import manifest from "../huhu-plugin.json";
import { apply, ledgerCapabilityDescriptors, type LedgerScopeRestoreGuard } from "../src/engine/index.js";

export async function ledgerEngine(
  directory: string,
  readOnly = false,
  clock?: { now(): number },
  options?: {
    notes?: boolean;
    zone?: () => string;
    scopeRestoreGuard?: (guard: LedgerScopeRestoreGuard) => void | (() => void);
  },
) {
  const vault = await Vault.open(directory, { create: !readOnly, readOnly });
  const registry = new CapabilityRegistry();
  const events = new EventBus(() => vault.id);
  const index = new VaultIndex(vault.root);
  const operations = new OperationLog(vault.files, path.join(vault.stateDir, "operations"));
  const repo = new SemanticRepository(vault.files, operations);
  const deletion = new SystemDeletion(vault.files, async ({ path: relative }) => {
    const target = path.join(vault.stateDir, "system-trash-fixture", randomUUID());
    mkdirSync(path.dirname(target), { recursive: true });
    renameSync(vault.files.abs(relative), target);
    return true;
  });
  const lifecycle = createHuhuContext({
    registry,
    events,
    vault: { files: vault.files, stateDir: vault.stateDir, vaultId: vault.id, repo, index, deletion },
    call: async () => {
      throw new Error("unexpected plugin call");
    },
  });
  const plugins = new PluginManager(lifecycle.root, lifecycle.facade, events, {
    selection: (id) =>
      id === "ledger" || id === "automations" ? { source: "user", enabled: true } : { source: "default" },
  });
  let runtime: PlanScheduler | undefined;
  const zone = options?.zone ?? (() => "Asia/Taipei");
  if (clock) {
    const now = () => new Date(clock.now());
    registry.declareDescriptors("automations", Object.values(planManagementDescriptors));
    plugins.register({
      manifest: PluginManifestSchema.parse(automationsManifest),
      apply(context, api) {
        runtime = applyPlanRuntime(context, api, {
          gate: new ScheduleGate(new VaultFiles(vault.stateDir, undefined, readOnly), now),
          now,
          timeZone: zone,
          sourceReason: (id) => plugins.status(id)?.reasonCode,
          autostart: false,
          actionIds: () => [DOMAIN_AUTOMATION_ACTIONS.recurring],
        });
      },
    });
  }
  registry.declareDescriptors("ledger", ledgerCapabilityDescriptors);
  plugins.register({
    manifest: PluginManifestSchema.parse(manifest),
    apply: (ctx, api) => apply(ctx, api, () => dispatcher, zone, options?.scopeRestoreGuard),
  });
  if (options?.notes) {
    await index.build();
    const notes = await import("../../notes/src/engine/index.js");
    const notesManifest = PluginManifestSchema.parse((await import("../../notes/huhu-plugin.json")).default);
    registry.declareDescriptors("notes", notes.notesCapabilityDescriptors);
    plugins.register({
      manifest: notesManifest,
      apply: (ctx, api) => {
        notes.apply(ctx, api);
      },
    });
  }
  const dispatcher: Dispatcher = new Dispatcher({
    registry,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: (id) => plugins.isEnabled(id),
    toolAccess: () => ({ state: "ready", revision: 0, choices: {} }),
    grantedPermissions: (id) => plugins.permissionsOf(id),
    pluginOrigin: () => "builtin",
  });
  await plugins.reconcile();
  const invoke = (capability: string, input: unknown = {}) =>
    dispatcher.call("desktop", { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
  async function call<T>(capability: string, input: unknown = {}): Promise<T> {
    const result = await invoke(capability, input);
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    return result.data as T;
  }
  let closed = false;
  return {
    call,
    invoke,
    plugins,
    vault,
    events,
    runtime,
    async close() {
      if (closed) return;
      closed = true;
      await plugins.disposeAll();
      await vault.close();
    },
  };
}
