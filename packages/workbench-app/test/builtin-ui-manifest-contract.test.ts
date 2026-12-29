import { builtinPluginMeta } from "@huhu/contracts/builtin-plugin-meta";
import { ContributionRegistry, createUiStore } from "@huhu/workbench";
import { expect, test } from "vitest";
import type { BuiltinUiManifestEntry, BuiltinUiManifestModule } from "../src/builtin-ui-manifest-contract.js";
import { BuiltinUiRegistry, builtinUiModules } from "../src/builtin-ui-registry.js";

test("the actual builtin manifest exports preserve a complete registry and every real module owner", () => {
  // This is checked by the existing strict workbench-app project, whose real
  // sources include the lazy renderer dependencies. Never weaken the root
  // reader's contract to an unchecked function or fabricated declaration list.
  const producer = { BuiltinUiRegistry, builtinUiModules } satisfies BuiltinUiManifestModule;
  const registry = new producer.BuiltinUiRegistry();
  expect(registry).toBeInstanceOf(ContributionRegistry);
  const entries = producer.builtinUiModules(registry, createUiStore(), null, () => false);
  expect(entries.map(({ id }) => id).sort()).toEqual(Object.keys(builtinPluginMeta).sort());
  expect(entries.find((entry) => entry.id === "tools")?.contributions.modules).toMatchObject([
    { id: "tools", plugin: "tools" },
  ]);
  for (const entry of entries) {
    expect(entry.contributions.modules?.find(({ id }) => id === entry.id)?.plugin).toBe(entry.id);
    for (const row of [
      ...(entry.contributions.commands ?? []),
      ...(entry.contributions.modules ?? []),
      ...(entry.contributions.settingsPages ?? []),
      ...(entry.contributions.homeWidgets ?? []),
    ])
      expect(row.plugin).toBe(entry.id);
  }
});

test("manifest typing rejects a base registry without intent capture, narrower factory and wrong contribution owner", () => {
  type Factory = BuiltinUiManifestModule["builtinUiModules"];
  type NarrowFactory = (
    registry: BuiltinUiRegistry,
    ui: Parameters<Factory>[1],
    engine: Parameters<Factory>[2],
    current: Parameters<Factory>[3],
  ) => ReturnType<Factory>;
  type Module = NonNullable<BuiltinUiManifestEntry["contributions"]["modules"]>[number];
  type WrongOwner = Omit<Module, "plugin"> & { plugin: number };
  type WrongEntry = Omit<BuiltinUiManifestEntry, "contributions"> & {
    contributions: Omit<BuiltinUiManifestEntry["contributions"], "modules"> & { modules: WrongOwner[] };
  };
  // Conditional type checks are positive semantic compiler checks of negative
  // assignability, not ts-ignore/expect-error or noCheck.
  const negatives = {
    missingIntent: false,
    narrowFactory: false,
    wrongOwner: false,
  } satisfies {
    missingIntent: typeof ContributionRegistry extends BuiltinUiManifestModule["BuiltinUiRegistry"] ? true : false;
    narrowFactory: NarrowFactory extends Factory ? true : false;
    wrongOwner: WrongEntry extends BuiltinUiManifestEntry ? true : false;
  };
  expect(negatives).toEqual({ missingIntent: false, narrowFactory: false, wrongOwner: false });
});
