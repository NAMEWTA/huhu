import { PluginManifestSchema } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import {
  CapabilityRegistry,
  createHuhuContext,
  EventBus,
  PluginManager,
  type PluginEntry,
  type ScopedServiceBinding,
  type VaultServices,
} from "../src/index.js";

function manager() {
  const events = new EventBus(() => "vault-fixture");
  const lifecycle = createHuhuContext({
    registry: new CapabilityRegistry(),
    events,
    vault: { vaultId: "vault-fixture" } as VaultServices,
    call: async () => null,
  });
  return new PluginManager(lifecycle.root, lifecycle.facade, events);
}

function manifest(id: string, origin: "builtin" | "external" = "builtin", permissions: string[] = []) {
  return PluginManifestSchema.parse({
    id,
    origin,
    permissions,
    defaultEnabled: true,
    title: id,
    description: "",
    version: "1.0.0",
  });
}

test.each([
  ["tool-provider", "tool-consumer"],
  ["tool-consumer", "tool-provider"],
] as const)("binds in enable order %s then %s and reconnects both actual lifetimes", async (first, second) => {
  const plugins = manager();
  const bindings: ScopedServiceBinding[] = [];
  const cleanup = vi.fn();
  const factory = vi.fn((binding: ScopedServiceBinding) => () => binding.consumer.pluginId);
  let grants = ["approved"];
  plugins.register({
    manifest: manifest("tool-provider"),
    apply: (_, api) => {
      api.provideScoped("tool-provider.host", factory);
    },
  });
  plugins.register({
    manifest: manifest("tool-consumer", "external", ["requested"]),
    grantedPermissions: () => grants,
    apply: (_, api) => {
      api.useService<() => string>("tool-provider.host", (readId, binding) => {
        expect(readId()).toBe("tool-consumer");
        bindings.push(binding);
        binding.onDispose(cleanup);
      });
    },
  });

  try {
    expect(await plugins.enable(first)).toBe("active");
    expect(factory).toHaveBeenCalledTimes(0);
    expect(await plugins.enable(second)).toBe("active");
    await vi.waitFor(() => expect(bindings).toHaveLength(1));
    const initial = bindings[0]!;
    expect(initial.consumer).toMatchObject({
      pluginId: "tool-consumer",
      origin: "external",
      vaultId: "vault-fixture",
      grants: ["approved"],
    });
    expect(initial.provider).toMatchObject({ pluginId: "tool-provider", origin: "builtin", vaultId: "vault-fixture" });
    grants = [];
    expect(initial.consumer.grants).toEqual([]);
    initial.assertActive();

    await plugins.disable("tool-provider");
    expect(plugins.state("tool-consumer")).toBe("active");
    expect(initial.signal.aborted).toBe(true);
    expect(() => initial.assertActive()).toThrow();
    expect(cleanup).toHaveBeenCalledTimes(1);
    await plugins.enable("tool-provider");
    await vi.waitFor(() => expect(bindings).toHaveLength(2));
    expect(bindings[1]!.provider.generation).not.toBe(initial.provider.generation);
    expect(bindings[1]!.consumer.generation).toBe(initial.consumer.generation);

    await plugins.disable("tool-consumer");
    expect(bindings[1]!.signal.aborted).toBe(true);
    expect(cleanup).toHaveBeenCalledTimes(2);
    await plugins.enable("tool-consumer");
    await vi.waitFor(() => expect(bindings).toHaveLength(3));
    expect(bindings[2]!.consumer.generation).not.toBe(initial.consumer.generation);
    expect(() => bindings[1]!.assertActive()).toThrow();
  } finally {
    await plugins.disposeAll();
  }
  expect(cleanup).toHaveBeenCalledTimes(3);
});

test("rejects a foreign service name and duplicate provision, and supports explicit release", async () => {
  const plugins = manager();
  let release: ReturnType<Parameters<PluginEntry["apply"]>[1]["provideScoped"]> | undefined;
  const setup = vi.fn();
  plugins.register({
    manifest: manifest("tool-provider"),
    apply: (_, api) => {
      expect(() => api.provideScoped("other-owner.host", () => null)).toThrow(
        expect.objectContaining({ code: "PERMISSION_DENIED" }),
      );
      release = api.provideScoped("tool-provider.host", () => "first");
      expect(() => api.provideScoped("tool-provider.host", () => "second")).toThrow();
    },
  });
  plugins.register({
    manifest: manifest("tool-consumer"),
    apply: (_, api) => {
      api.useService("tool-provider.host", setup);
    },
  });
  try {
    await plugins.enable("tool-consumer");
    expect(await plugins.enable("tool-provider")).toBe("active");
    await vi.waitFor(() => expect(setup).toHaveBeenCalledTimes(1));
    const [value, binding] = setup.mock.calls[0]! as [string, ScopedServiceBinding];
    expect(value).toBe("first");
    await release?.();
    expect(binding.signal.aborted).toBe(true);
    await release?.();
    expect(setup).toHaveBeenCalledTimes(1);
  } finally {
    await plugins.disposeAll();
  }
});

test.each(["tool-provider", "tool-consumer"])("revokes and drains late setup cleanup when %s stops", async (target) => {
  const plugins = manager();
  let markStarted!: (binding: ScopedServiceBinding) => void;
  let releaseSetup!: () => void;
  const started = new Promise<ScopedServiceBinding>((resolve) => {
    markStarted = resolve;
  });
  const finish = new Promise<void>((resolve) => {
    releaseSetup = resolve;
  });
  const early = vi.fn();
  const late = vi.fn();
  plugins.register({
    manifest: manifest("tool-provider"),
    apply: (_, api) => {
      api.provideScoped("tool-provider.host", () => null);
    },
  });
  plugins.register({
    manifest: manifest("tool-consumer"),
    apply: (_, api) => {
      api.useService("tool-provider.host", async (_, binding) => {
        binding.onDispose(early);
        markStarted(binding);
        await finish;
        expect(() => binding.onDispose(vi.fn())).toThrow();
        return late;
      });
    },
  });
  try {
    await plugins.enable("tool-provider");
    await plugins.enable("tool-consumer");
    const binding = await started;
    await plugins.disable(target);
    expect(binding.signal.aborted).toBe(true);
    expect(early).toHaveBeenCalledTimes(1);
    expect(late).not.toHaveBeenCalled();
    releaseSetup();
    await vi.waitFor(() => expect(late).toHaveBeenCalledTimes(1));
  } finally {
    releaseSetup();
    await plugins.disposeAll();
  }
});
