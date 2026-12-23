import { PluginManifestSchema, type BuiltinPlanDefinition, type PlanPrincipal } from "@huhu/contracts";
import {
  CapabilityRegistry,
  createHuhuContext,
  EventBus,
  PluginManager,
  type ScopedServiceBinding,
  type VaultServices,
} from "@huhu/kernel";
import { expect, test, vi } from "vitest";
import extensionManifest from "../../../tests/fixtures/automation-action/extension/huhu-plugin.json";
import {
  ActionRegistry,
  AUTOMATIONS_HOST_SERVICE,
  type AutomationRegistration,
} from "../src/engine/action-registry.js";
import type { PolicyPrincipal, VerifyPlanObject } from "../src/engine/policy.js";

const parsedExtension = PluginManifestSchema.parse(extensionManifest);
const action = parsedExtension.contributes.automationActions![0]!.definition;
const target = { kind: "fixture-object", id: "first" };
const principal: PolicyPrincipal = {
  vaultId: "fixture-vault",
  identity: ["instance", "desktop", "fixture"],
  vaultReadOnly: false,
  permissions: ["preview"],
};

function setup() {
  const events = new EventBus(() => "fixture-vault");
  const ctx = createHuhuContext({
    registry: new CapabilityRegistry(),
    events,
    vault: { vaultId: "fixture-vault" } as VaultServices,
    call: async () => null,
  });
  const manager = new PluginManager(ctx.root, ctx.facade, events);
  const registry = new ActionRegistry("fixture-vault");
  manager.register({
    manifest: manifest("automations"),
    apply: (_, api) => {
      registry.provide(api);
    },
  });
  return { manager, registry, events };
}

function manifest(id: string) {
  return PluginManifestSchema.parse({
    id,
    title: id,
    description: "",
    origin: "builtin",
    defaultEnabled: true,
    version: "1.0.0",
  });
}

function callbacks() {
  return {
    preflight: vi.fn(async () => ({ kind: "ready", safeSummary: "ready" }) as const),
    execute: vi.fn(
      async () => ({ state: "accepted", operationRef: "op", domainRef: null, safeSummary: "accepted" }) as const,
    ),
    verifyObject: vi.fn<VerifyPlanObject>((_selector, object) =>
      object.id === "first" || object.id === "second" ? "allowed" : "not-owned",
    ),
  };
}

test("binds action and object ownership to the live host, and removes dependent definitions", async () => {
  const { manager, registry } = setup();
  const definition = { ...action, actionId: "fixture.record" };
  const builtin: BuiltinPlanDefinition = {
    definitionId: "fixture.prepare",
    actionId: definition.actionId,
    version: "1",
    instanceScope: "object",
    defaults: { trigger: { kind: "interval", every: 30, unit: "minutes" }, params: {} },
    fixed: {},
    overridable: ["trigger.every"],
    operations: ["runNow"],
  };
  const handles: Array<{ host: AutomationRegistration; registration: ScopedServiceBinding; removeAction: () => void }> =
    [];
  const handlers = callbacks();
  manager.register({
    manifest: manifest("fixture"),
    apply: (_, api) => {
      api.useService<AutomationRegistration>(AUTOMATIONS_HOST_SERVICE, (host, registration) => {
        expect(() => host.registerAction(action, handlers)).toThrow(expect.objectContaining({ code: "INVALID_INPUT" }));
        const removeAction = host.registerAction(definition, handlers);
        expect(() => host.registerAction(definition, handlers)).toThrow(
          expect.objectContaining({ code: "NAME_CONFLICT" }),
        );
        expect(() => host.registerBuiltin({ ...builtin, definitionId: "foreign.prepare" })).toThrow(
          expect.objectContaining({ code: "INVALID_INPUT" }),
        );
        host.registerBuiltin(builtin);
        expect(() => host.registerBuiltin(builtin)).toThrow(expect.objectContaining({ code: "NAME_CONFLICT" }));
        handles.push({ host, registration, removeAction });
      });
    },
  });
  try {
    await manager.enable("fixture");
    expect(registry.listActions()).toEqual([]);
    await manager.enable("automations");
    await vi.waitFor(() => expect(handles).toHaveLength(1));
    const registered = registry.getAction(definition.actionId)!;
    const selector = registered.definition.selectors[0]!;
    expect(registered.pluginId).toBe("fixture");
    expect(registry.getBuiltin(builtin.definitionId)).toEqual(builtin);
    expect(await registered.verifyObject(selector, target, principal)).toBe("allowed");
    expect(await registered.verifyObject(selector, { ...target, id: "second" }, principal)).toBe("allowed");
    expect(await registered.verifyObject(selector, { ...target, id: "foreign" }, principal)).toBe("not-owned");
    expect(await registered.verifyObject(selector, { ...target, kind: "foreign-kind" }, principal)).toBe("invalid");
    expect(await registered.verifyObject(selector, target, { ...principal, vaultId: "foreign-vault" })).toBe(
      "not-owned",
    );
    expect(handlers.verifyObject).toHaveBeenCalledTimes(3);

    handles[0]!.removeAction();
    expect(registered.signal.aborted).toBe(true);
    expect(registry.getBuiltin(builtin.definitionId)).toBeUndefined();
    await manager.disable("automations");
    expect(registry.listActions()).toEqual([]);
    await manager.enable("automations");
    await vi.waitFor(() => expect(handles).toHaveLength(2));
    expect(handles[1]!.registration.provider.generation).not.toBe(handles[0]!.registration.provider.generation);
    handles[0]!.removeAction();
    expect(registry.getAction(definition.actionId)).toBeDefined();
    expect(() => handles[0]!.host.registerBuiltin(builtin)).toThrow();
    await manager.disable("fixture");
    expect(registry.getAction(definition.actionId)).toBeUndefined();
  } finally {
    await manager.disposeAll();
  }
});

test("uses current external grants and cancels an in-flight handler when its consumer stops", async () => {
  const { manager, registry, events } = setup();
  const observed = vi.fn();
  const declined = vi.fn();
  let markStarted!: (signal: AbortSignal) => void;
  let releaseHandler!: () => void;
  const started = new Promise<AbortSignal>((resolve) => {
    markStarted = resolve;
  });
  const finish = new Promise<void>((resolve) => {
    releaseHandler = resolve;
  });
  let grants = ["automations.register"];
  const externalHandlers = {
    ...callbacks(),
    async preflight(_input: unknown, context: { signal: AbortSignal }) {
      markStarted(context.signal);
      await finish;
      return { kind: "ready", safeSummary: "delayed" } as const;
    },
  };
  manager.register({ manifest: manifest("notes"), apply: () => undefined });
  manager.register({
    manifest: { ...parsedExtension, defaultEnabled: true },
    grantedPermissions: () => grants,
    apply: (_, api) => {
      api.events.subscribe((event) => {
        if (event.type === "entity.changed" && "kind" in event.payload && event.payload.kind === "automation-plan")
          observed(event.payload.id);
      });
      expect(() =>
        api.events.publish("entity.changed", { kind: "automation-plan", id: "spoof", op: "updated" }),
      ).toThrow(expect.objectContaining({ code: "PERMISSION_DENIED" }));
      api.useService<AutomationRegistration>(AUTOMATIONS_HOST_SERVICE, (host) => {
        expect(() => host.registerBuiltin({} as BuiltinPlanDefinition)).toThrow(
          expect.objectContaining({ code: "PERMISSION_DENIED" }),
        );
        host.registerAction(action, externalHandlers);
      });
    },
  });
  manager.register({
    manifest: PluginManifestSchema.parse({
      ...manifest("ungranted-fixture"),
      origin: "external",
      permissions: ["automations.register"],
    }),
    apply: (_, api) => {
      api.useService(AUTOMATIONS_HOST_SERVICE, declined);
    },
  });
  try {
    await manager.enable("automations");
    await manager.enable("notes");
    await manager.enable("ungranted-fixture");
    await manager.enable(parsedExtension.id);
    await vi.waitFor(() => expect(registry.getAction(action.actionId)).toBeDefined());
    expect(declined).not.toHaveBeenCalled();
    const registered = registry.getAction(action.actionId)!;
    const context = {
      principal: ["instance", "desktop", "fixture"] as PlanPrincipal,
      signal: new AbortController().signal,
    };
    const hint = { kind: "automation-plan", planId: "sample", id: "sample", op: "updated" } as const;
    events.publish("entity.changed", { ...hint, sourcePlugin: "other" });
    events.publish("entity.changed", { ...hint, sourcePlugin: parsedExtension.id });
    expect(observed.mock.calls).toEqual([["sample"]]);
    grants = [];
    events.publish("entity.changed", { ...hint, sourcePlugin: parsedExtension.id });
    expect(observed).toHaveBeenCalledTimes(1);
    expect(registry.getAction(action.actionId)).toBeUndefined();
    await expect(registered.handlers.preflight({ target, params: {} }, context)).rejects.toMatchObject({
      code: "PERMISSION_DENIED",
    });
    grants = ["automations.register"];

    const call = registered.handlers.preflight({ target, params: {} }, context);
    const rejected = expect(call).rejects.toMatchObject({ name: "AbortError" });
    const signal = await started;
    await manager.disable(parsedExtension.id);
    expect(signal.aborted).toBe(true);
    releaseHandler();
    await rejected;
    expect(registry.getAction(action.actionId)).toBeUndefined();
  } finally {
    releaseHandler();
    await manager.disposeAll();
  }
});
